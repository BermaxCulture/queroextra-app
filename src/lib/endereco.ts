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

/**
 * Distância em km entre dois pontos (fórmula de Haversine). Usada para ordenar
 * vagas por proximidade e filtrar pelo raio do freelancer.
 */
export function distanciaKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (g: number) => (g * Math.PI) / 180
  const R = 6371 // raio da Terra em km
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

/** Formata uma distância em km para exibição (ex: "2,5 km" ou "800 m"). */
export function formatDistancia(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`
  return `${km.toFixed(1).replace('.', ',')} km`
}
