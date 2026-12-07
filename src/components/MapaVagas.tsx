import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { formatDistancia } from '@/lib/endereco'

export interface VagaMapa {
  id: string
  titulo: string
  valor: number
  categoria: string | null
  cidade: string | null
  estado: string | null
  local: string | null
  empresaNome: string
  latitude: number | null
  longitude: number | null
  distanciaKm: number | null
}

interface MapaVagasProps {
  vagas: VagaMapa[]
  userLat: number | null
  userLng: number | null
  raioKm: number | null
  onSelectVaga: (id: string) => void
}

// Fallback: centro de São Paulo quando não há localização do freelancer.
const SP_CENTER: L.LatLngExpression = [-23.5505, -46.6333]

const brl = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0 })

// Pino com o valor da vaga — pílula branca clean, com um ponto da cor da marca.
function pinVaga(valor: number) {
  return L.divIcon({
    className: '',
    html: `<div style="transform:translate(-50%,-100%);white-space:nowrap;display:flex;align-items:center;gap:5px;background:#ffffff;color:#1a1a2e;font-weight:600;font-size:12px;line-height:1;padding:6px 10px;border-radius:9999px;border:1px solid rgba(16,24,40,.06);box-shadow:0 2px 6px rgba(16,24,40,.18);cursor:pointer"><span style="width:7px;height:7px;border-radius:9999px;background:#F5C518;flex:none"></span>${brl(valor)}</div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  })
}

// Marcador de "você" (localização do freelancer).
const pinVoce = L.divIcon({
  className: '',
  html: `<div style="transform:translate(-50%,-50%);width:16px;height:16px;border-radius:9999px;background:#2563eb;border:3px solid #fff;box-shadow:0 0 0 2px rgba(37,99,235,.4)"></div>`,
  iconSize: [0, 0],
  iconAnchor: [0, 0],
})

export default function MapaVagas({
  vagas,
  userLat,
  userLng,
  raioKm,
  onSelectVaga,
}: MapaVagasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layerRef = useRef<L.LayerGroup | null>(null)
  const onSelectRef = useRef(onSelectVaga)
  onSelectRef.current = onSelectVaga

  // Monta o mapa uma vez.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    const map = L.map(containerRef.current, {
      center: SP_CENTER,
      zoom: 11,
      scrollWheelZoom: true,
    })
    // Basemap claro e minimalista (Esri Light Gray) — sem chave de API, deixa os pinos em evidência.
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
      attribution: 'Tiles &copy; Esri',
      maxZoom: 16,
    }).addTo(map)
    // Camada de rótulos (ruas e bairros) por cima do cinza.
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 16,
    }).addTo(map)
    layerRef.current = L.layerGroup().addTo(map)
    mapRef.current = map
    setTimeout(() => map.invalidateSize(), 50)

    return () => {
      map.remove()
      mapRef.current = null
      layerRef.current = null
    }
  }, [])

  // (Re)desenha pinos sempre que as vagas ou a localização mudam.
  useEffect(() => {
    const map = mapRef.current
    const layer = layerRef.current
    if (!map || !layer) return

    layer.clearLayers()
    const bounds: L.LatLngExpression[] = []

    // Localização do freelancer + círculo do raio.
    if (typeof userLat === 'number' && typeof userLng === 'number') {
      L.marker([userLat, userLng], { icon: pinVoce, interactive: false }).addTo(layer)
      bounds.push([userLat, userLng])
      if (raioKm && raioKm > 0) {
        const circ = L.circle([userLat, userLng], {
          radius: raioKm * 1000,
          color: '#E8B008',
          weight: 1,
          dashArray: '4 4',
          fillColor: '#F5C518',
          fillOpacity: 0.05,
        }).addTo(layer)
        bounds.push(
          circ.getBounds().getNorthEast(),
          circ.getBounds().getSouthWest()
        )
      }
    }

    // Pinos das vagas com coordenadas.
    for (const v of vagas) {
      if (typeof v.latitude !== 'number' || typeof v.longitude !== 'number') continue
      const marker = L.marker([v.latitude, v.longitude], { icon: pinVaga(v.valor) }).addTo(layer)
      bounds.push([v.latitude, v.longitude])

      const localTexto =
        [v.local, v.cidade, v.estado].filter(Boolean).join(', ') || 'Local não informado'
      const distTexto =
        typeof v.distanciaKm === 'number' ? ` · a ${formatDistancia(v.distanciaKm)}` : ''

      const el = document.createElement('div')
      el.style.minWidth = '180px'
      el.innerHTML = `
        <div style="font-weight:700;font-size:14px;color:#1a1a2e;margin-bottom:2px">${escapeHtml(v.titulo)}</div>
        <div style="font-size:12px;color:#6b7280;margin-bottom:4px">${escapeHtml(v.empresaNome)}</div>
        <div style="font-size:12px;color:#6b7280;margin-bottom:6px">${escapeHtml(localTexto)}${distTexto}</div>
        <div style="font-weight:700;font-size:15px;color:#1a1a2e;margin-bottom:8px">${brl(v.valor)}</div>
        <button type="button" data-ver style="width:100%;background:#F5C518;color:#1a1a2e;font-weight:700;font-size:13px;border:none;border-radius:8px;padding:8px 0;cursor:pointer">Ver vaga</button>
      `
      el.querySelector('[data-ver]')?.addEventListener('click', () => onSelectRef.current(v.id))
      marker.bindPopup(el, { closeButton: true, minWidth: 180 })
    }

    if (bounds.length > 1) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [40, 40], maxZoom: 15 })
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 14)
    } else {
      map.setView(SP_CENTER, 11)
    }
  }, [vagas, userLat, userLng, raioKm])

  return (
    <div
      ref={containerRef}
      className="h-[70vh] min-h-[360px] w-full rounded-qe-md overflow-hidden border border-qe-gray-200 z-0"
      style={{ background: '#eef1f4' }}
    />
  )
}

// Evita HTML injetado no popup via dados da vaga.
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
