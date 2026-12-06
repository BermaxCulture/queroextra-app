// Helpers de endereço: busca por CEP (ViaCEP) e geocodificação (Nominatim/OSM).
// Ambos são gratuitos e sem chave. Usados para preencher endereço a partir do
// CEP e obter latitude/longitude para o mapa de vagas.

export interface CepResult {
  logradouro: string
  bairro: string
  cidade: string
  estado: string
}

/** Busca o endereço de um CEP via ViaCEP. Retorna null se não encontrado. */
export async function buscarCep(cep: string): Promise<CepResult | null> {
  const raw = cep.replace(/\D/g, '')
  if (raw.length !== 8) return null
  try {
    const res = await fetch(`https://viacep.com.br/ws/${raw}/json/`)
    const data = await res.json()
    if (!data || data.erro) return null
    return {
      logradouro: data.logradouro ?? '',
      bairro: data.bairro ?? '',
      cidade: data.localidade ?? '',
      estado: data.uf ?? '',
    }
  } catch {
    return null
  }
}

/** Geocodifica um texto de endereço (ou CEP) via Nominatim (OpenStreetMap). */
export async function geocodeEndereco(
  query: string
): Promise<{ lat: number; lng: number } | null> {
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
    // sem geocodificação — a vaga fica sem coordenadas (não aparece no mapa)
  }
  return null
}

/** Aplica a máscara 00000-000 a um CEP digitado. */
export function formatCep(value: string): string {
  const raw = value.replace(/\D/g, '').slice(0, 8)
  return raw.length > 5 ? `${raw.slice(0, 5)}-${raw.slice(5)}` : raw
}
