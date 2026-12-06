import { useState } from 'react'
import { MapPin, Briefcase, ArrowRight, ArrowLeft, LocateFixed } from 'lucide-react'
import { Input, Button, Select, useToast } from '@/components/ui'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { JOB_CATEGORIES, JOB_CATEGORY_ICONS } from '@/pages/empresa/jobConstants'
import {
  EXPERIENCIA_OPTIONS,
  RAIO_MIN_KM,
  RAIO_MAX_KM,
  RAIO_DEFAULT_KM,
} from '@/constants/freelancerPerfil'
import MapaRaio from '@/components/MapaRaio'

const OUTROS = 'Outros'

const ESTADOS_BR = [
  'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA',
  'MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN',
  'RS','RO','RR','SC','SP','SE','TO',
].map((uf) => ({ value: uf, label: uf }))

// Geocodifica um texto de endereço (ou CEP) via Nominatim (OpenStreetMap).
async function geocodeEndereco(query: string): Promise<{ lat: number; lng: number } | null> {
  const q = query.trim()
  if (!q) return null
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&q=${encodeURIComponent(q)}`
    const res = await fetch(url, { headers: { 'Accept-Language': 'pt-BR' } })
    const data = await res.json()
    if (Array.isArray(data) && data[0]?.lat && data[0]?.lon) {
      return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) }
    }
  } catch {
    // sem geocodificação — o usuário posiciona o pino no mapa
  }
  return null
}

export default function FreelancerPerfilOnboarding() {
  const { freelancer, profile, refreshFreelancer, refreshProfile } = useAuth()
  const { showToast } = useToast()

  const [step, setStep] = useState(1)
  const [saving, setSaving] = useState(false)
  const [geocoding, setGeocoding] = useState(false)
  const [geolocating, setGeolocating] = useState(false)

  // Etapa 1 — trabalhos, experiência, valor
  const [habilidades, setHabilidades] = useState<string[]>(freelancer?.habilidades ?? [])
  const [habilidadesOutros, setHabilidadesOutros] = useState<string>(
    freelancer?.habilidades_outros ?? ''
  )
  const [experiencia, setExperiencia] = useState<string>(freelancer?.anos_experiencia ?? '')
  const [valorCentavos, setValorCentavos] = useState<number>(
    freelancer?.valor_hora ? Math.round(freelancer.valor_hora * 100) : 0
  )

  // Etapa 2 — endereço, raio, mapa
  const [cep, setCep] = useState(profile?.cep ?? '')
  const [rua, setRua] = useState(profile?.rua ?? '')
  const [numero, setNumero] = useState(profile?.numero ?? '')
  const [complemento, setComplemento] = useState(profile?.complemento ?? '')
  const [bairro, setBairro] = useState(profile?.bairro ?? '')
  const [cidade, setCidade] = useState(profile?.cidade ?? '')
  const [estado, setEstado] = useState(profile?.estado ?? '')
  const [raioKm, setRaioKm] = useState<number>(freelancer?.raio_km ?? RAIO_DEFAULT_KM)
  const [lat, setLat] = useState<number | null>(freelancer?.latitude ?? null)
  const [lng, setLng] = useState<number | null>(freelancer?.longitude ?? null)
  const [loadingCep, setLoadingCep] = useState(false)

  const valorFmt =
    valorCentavos === 0
      ? ''
      : (valorCentavos / 100).toLocaleString('pt-BR', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })

  const toggleHabilidade = (skill: string) => {
    setHabilidades((cur) =>
      cur.includes(skill) ? cur.filter((h) => h !== skill) : [...cur, skill]
    )
  }

  const handleValorChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 7)
    setValorCentavos(parseInt(digits || '0', 10))
  }

  const handleCepChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 8)
    setCep(raw.length > 5 ? `${raw.slice(0, 5)}-${raw.slice(5)}` : raw)
  }

  const handleCepBlur = async () => {
    const raw = cep.replace(/\D/g, '')
    if (raw.length !== 8) return
    setLoadingCep(true)
    try {
      const res = await fetch(`https://viacep.com.br/ws/${raw}/json/`)
      const data = await res.json()
      if (!data.erro) {
        const novaRua = data.logradouro ?? ''
        const novoBairro = data.bairro ?? ''
        const novaCidade = data.localidade ?? ''
        const novoEstado = data.uf ?? ''
        setRua(novaRua)
        setBairro(novoBairro)
        setCidade(novaCidade)
        setEstado(novoEstado)
        // Centraliza o mapa no endereço encontrado.
        const geo = await geocodeEndereco(
          `${novaRua}, ${novaCidade} - ${novoEstado}, ${raw}`
        )
        if (geo) {
          setLat(geo.lat)
          setLng(geo.lng)
        }
      }
    } catch {
      // usuário preenche manualmente
    } finally {
      setLoadingCep(false)
    }
  }

  const handleLocalizar = async () => {
    setGeocoding(true)
    // Tenta do mais específico ao mais amplo: endereço completo, cidade/UF, CEP.
    const completo = [rua && numero ? `${rua}, ${numero}` : rua, bairro, cidade, estado]
      .filter(Boolean)
      .join(', ')
    const raw = cep.replace(/\D/g, '')
    let geo = await geocodeEndereco(completo)
    if (!geo && cidade && estado) geo = await geocodeEndereco(`${cidade}, ${estado}`)
    if (!geo && raw.length === 8) geo = await geocodeEndereco(`${raw}, Brasil`)
    setGeocoding(false)
    if (geo) {
      setLat(geo.lat)
      setLng(geo.lng)
    } else {
      showToast('Não encontramos o endereço. Use "Minha localização" ou toque no mapa.', 'info')
    }
  }

  const handleUsarLocalizacao = () => {
    if (!navigator.geolocation) {
      showToast('Seu navegador não suporta localização automática.', 'error')
      return
    }
    setGeolocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude)
        setLng(pos.coords.longitude)
        setGeolocating(false)
      },
      () => {
        setGeolocating(false)
        showToast('Não foi possível obter sua localização. Preencha o CEP ou toque no mapa.', 'info')
      },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  const outrosPreenchido = !habilidades.includes(OUTROS) || habilidadesOutros.trim().length > 0
  const step1Valido =
    habilidades.length >= 1 && !!experiencia && valorCentavos > 0 && outrosPreenchido

  const handleNext = () => {
    if (!step1Valido) {
      showToast('Selecione ao menos um trabalho, a experiência e o valor da hora.', 'error')
      return
    }
    setStep(2)
    // Tenta localizar no mapa ao entrar, se ainda não há pino.
    if (lat === null || lng === null) {
      void handleLocalizar()
    }
  }

  const step2Valido =
    cep.replace(/\D/g, '').length === 8 &&
    !!rua && !!numero && !!bairro && !!cidade && !!estado &&
    lat !== null && lng !== null

  const handleSalvar = async () => {
    if (!freelancer || !profile) return
    if (!step2Valido) {
      showToast('Preencha o endereço e marque sua localização no mapa.', 'error')
      return
    }
    setSaving(true)
    try {
      const { error: errFree } = await supabase
        .from('freelancers')
        .update({
          habilidades,
          habilidades_outros: habilidades.includes(OUTROS) ? habilidadesOutros.trim() : null,
          anos_experiencia: experiencia,
          valor_hora: valorCentavos / 100,
          raio_km: raioKm,
          latitude: lat,
          longitude: lng,
          perfil_completo_at: new Date().toISOString(),
        })
        .eq('id', freelancer.id)
      if (errFree) throw errFree

      const { error: errProf } = await supabase
        .from('profiles')
        .update({
          cep: cep.replace(/\D/g, ''),
          rua,
          numero,
          complemento,
          bairro,
          cidade,
          estado,
        })
        .eq('id', profile.id)
      if (errProf) throw errProf

      await Promise.all([refreshFreelancer(), refreshProfile()])
      showToast('Perfil completo! Boa sorte nas vagas.', 'success')
    } catch (err: any) {
      showToast(`Não foi possível salvar: ${err?.message ?? 'tente novamente'}`, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[9998] bg-qe-bg-page overflow-y-auto">
      <div className="min-h-full flex flex-col items-center px-4 py-8">
        <div className="w-full max-w-[560px]">
          {/* Cabeçalho */}
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-qe-yellow-subtle mb-3">
              {step === 1 ? (
                <Briefcase size={24} className="text-qe-yellow-text" />
              ) : (
                <MapPin size={24} className="text-qe-yellow-text" />
              )}
            </div>
            <h1 className="text-[22px] font-bold text-qe-gray-900">
              {step === 1 ? 'Sobre o seu trabalho' : 'Onde você atende'}
            </h1>
            <p className="text-[13px] text-qe-gray-500 mt-1">
              {step === 1
                ? 'Isso ajuda as empresas a te encontrarem.'
                : 'Defina seu endereço e até onde você vai.'}
            </p>
            {/* Indicador de passo */}
            <div className="flex items-center gap-2 justify-center mt-4">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className={[
                    'h-1.5 rounded-full transition-all duration-300',
                    i === step ? 'w-8 bg-qe-yellow' : i < step ? 'w-4 bg-qe-yellow/40' : 'w-4 bg-qe-gray-200',
                  ].join(' ')}
                />
              ))}
            </div>
          </div>

          <div className="bg-white rounded-[20px] p-6 shadow-qe-lg border border-qe-gray-100 space-y-5">
            {step === 1 && (
              <>
                <div className="space-y-3">
                  <p className="text-[13px] font-semibold text-qe-gray-700">
                    Quais trabalhos você faz?
                  </p>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                    {JOB_CATEGORIES.map((cat) => {
                      const Icon = JOB_CATEGORY_ICONS[cat]
                      const selected = habilidades.includes(cat)
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => toggleHabilidade(cat)}
                          className="flex flex-col items-center gap-1.5 group"
                        >
                          <span
                            className={[
                              'w-14 h-14 rounded-2xl flex items-center justify-center transition-colors border-[1.5px]',
                              selected
                                ? 'bg-qe-yellow border-qe-yellow text-qe-black'
                                : 'bg-qe-white border-qe-gray-200 text-qe-gray-600 group-hover:border-qe-gray-400',
                            ].join(' ')}
                          >
                            {Icon ? <Icon size={22} /> : null}
                          </span>
                          <span className="text-[11px] font-semibold text-qe-gray-700 text-center leading-tight">
                            {cat}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                  {habilidades.includes(OUTROS) && (
                    <Input
                      label="Qual outro trabalho?"
                      placeholder="Ex: DJ, fotógrafo, manobrista..."
                      value={habilidadesOutros}
                      onChange={(e) => setHabilidadesOutros(e.target.value)}
                    />
                  )}
                </div>

                <Select
                  label="Tempo de experiência"
                  placeholder="Selecione..."
                  options={[...EXPERIENCIA_OPTIONS]}
                  value={experiencia}
                  onChange={(val) => setExperiencia(val)}
                />

                <Input
                  label="Valor por hora (R$)"
                  placeholder="0,00"
                  inputMode="numeric"
                  value={valorFmt}
                  onChange={handleValorChange}
                  helperText="Quanto você cobra por hora de trabalho."
                />

                <Button
                  size="lg"
                  onClick={handleNext}
                  trailingIcon={<ArrowRight size={20} />}
                  disabled={!step1Valido}
                >
                  Próximo
                </Button>
              </>
            )}

            {step === 2 && (
              <>
                <Input
                  label="CEP"
                  placeholder="00000-000"
                  inputMode="numeric"
                  value={cep}
                  onChange={handleCepChange}
                  onBlur={handleCepBlur}
                  helperText={loadingCep ? 'Buscando endereço...' : undefined}
                />
                <Input
                  label="Rua / Logradouro"
                  placeholder="Ex: Rua das Flores"
                  value={rua}
                  onChange={(e) => setRua(e.target.value)}
                />
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Número"
                    placeholder="123"
                    inputMode="numeric"
                    value={numero}
                    onChange={(e) => setNumero(e.target.value)}
                  />
                  <Input
                    label="Complemento"
                    placeholder="Apto 4 (opcional)"
                    value={complemento}
                    onChange={(e) => setComplemento(e.target.value)}
                  />
                </div>
                <Input
                  label="Bairro"
                  placeholder="Ex: Centro"
                  value={bairro}
                  onChange={(e) => setBairro(e.target.value)}
                />
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Cidade"
                    placeholder="Ex: São Paulo"
                    value={cidade}
                    onChange={(e) => setCidade(e.target.value)}
                  />
                  <Select
                    label="Estado"
                    placeholder="UF"
                    options={ESTADOS_BR}
                    value={estado}
                    onChange={(val) => setEstado(val)}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-[13px] font-semibold text-qe-gray-700">
                      Raio de atendimento
                    </p>
                    <span className="text-[13px] font-bold text-qe-yellow-text">{raioKm} km</span>
                  </div>
                  <input
                    type="range"
                    min={RAIO_MIN_KM}
                    max={RAIO_MAX_KM}
                    value={raioKm}
                    onChange={(e) => setRaioKm(parseInt(e.target.value, 10))}
                    className="w-full accent-qe-yellow"
                  />
                </div>

                <div className="space-y-2">
                  <p className="text-[13px] font-semibold text-qe-gray-700">Sua localização</p>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleUsarLocalizacao}
                      loading={geolocating}
                      leadingIcon={<LocateFixed size={16} />}
                      className="flex-1"
                    >
                      Minha localização
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleLocalizar}
                      loading={geocoding}
                      leadingIcon={<MapPin size={16} />}
                      className="flex-1"
                    >
                      Pelo endereço
                    </Button>
                  </div>
                  <MapaRaio
                    lat={lat}
                    lng={lng}
                    raioKm={raioKm}
                    onPinChange={(la, ln) => {
                      setLat(la)
                      setLng(ln)
                    }}
                  />
                  <p className="text-[11px] text-qe-gray-400">
                    {lat !== null
                      ? 'Arraste o pino ou toque no mapa para ajustar o ponto exato.'
                      : 'Use os botões acima ou toque no mapa para marcar sua localização.'}
                  </p>
                </div>

                <div className="flex gap-3 pt-1">
                  <Button
                    variant="secondary"
                    size="lg"
                    onClick={() => setStep(1)}
                    leadingIcon={<ArrowLeft size={20} />}
                    className="flex-1"
                  >
                    Voltar
                  </Button>
                  <Button
                    size="lg"
                    onClick={handleSalvar}
                    loading={saving}
                    disabled={!step2Valido}
                    className="flex-1"
                  >
                    Concluir
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
