import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

interface MapaRaioProps {
  lat: number | null
  lng: number | null
  raioKm: number
  /** Chamado quando o usuário arrasta o pino ou clica no mapa para posicionar. */
  onPinChange: (lat: number, lng: number) => void
}

// Centro padrão (Brasil) quando ainda não há coordenadas.
const BRASIL_CENTER: L.LatLngExpression = [-14.235, -51.925]

// Pino simples via divIcon — evita depender dos PNGs do Leaflet (que quebram
// com bundlers) e já sai na cor da marca.
const pinIcon = L.divIcon({
  className: '',
  html: `<div style="transform:translate(-50%,-100%);font-size:30px;line-height:1;filter:drop-shadow(0 1px 1px rgba(0,0,0,.35))">📍</div>`,
  iconSize: [0, 0],
  iconAnchor: [0, 0],
})

export default function MapaRaio({ lat, lng, raioKm, onPinChange }: MapaRaioProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markerRef = useRef<L.Marker | null>(null)
  const circleRef = useRef<L.Circle | null>(null)
  const raioKmRef = useRef(raioKm)
  raioKmRef.current = raioKm
  const onPinChangeRef = useRef(onPinChange)
  onPinChangeRef.current = onPinChange

  // Cria/move o pino e o círculo numa posição e avisa o pai.
  const setPin = (map: L.Map, lat2: number, lng2: number, notify: boolean) => {
    const pos: L.LatLngExpression = [lat2, lng2]
    if (!markerRef.current) {
      const marker = L.marker(pos, { draggable: true, icon: pinIcon }).addTo(map)
      marker.on('dragend', () => {
        const p = marker.getLatLng()
        circleRef.current?.setLatLng(p)
        onPinChangeRef.current(p.lat, p.lng)
      })
      markerRef.current = marker
    } else {
      markerRef.current.setLatLng(pos)
    }
    if (!circleRef.current) {
      circleRef.current = L.circle(pos, {
        radius: raioKmRef.current * 1000,
        color: '#E8B008',
        fillColor: '#F5C518',
        fillOpacity: 0.15,
        weight: 2,
      }).addTo(map)
    } else {
      circleRef.current.setLatLng(pos)
    }
    if (notify) onPinChangeRef.current(lat2, lng2)
  }

  // Monta o mapa uma vez.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const hasCoords = typeof lat === 'number' && typeof lng === 'number'
    const map = L.map(containerRef.current, {
      center: hasCoords ? [lat as number, lng as number] : BRASIL_CENTER,
      zoom: hasCoords ? 13 : 4,
      scrollWheelZoom: false,
    })
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map)
    mapRef.current = map

    if (hasCoords) setPin(map, lat as number, lng as number, false)

    // Clicar no mapa posiciona o pino (fallback quando não geocodifica).
    map.on('click', (e: L.LeafletMouseEvent) => {
      setPin(map, e.latlng.lat, e.latlng.lng, true)
    })

    // Layout dentro de modal: garante que o mapa meça o container certo.
    setTimeout(() => map.invalidateSize(), 50)

    return () => {
      map.remove()
      mapRef.current = null
      markerRef.current = null
      circleRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Reage a mudança de coordenadas (ex: geocodificação do endereço).
  useEffect(() => {
    const map = mapRef.current
    if (!map || typeof lat !== 'number' || typeof lng !== 'number') return
    setPin(map, lat, lng, false)
    // Enquadra o círculo inteiro para a pessoa ver a localização e o raio.
    if (circleRef.current) {
      map.fitBounds(circleRef.current.getBounds(), { padding: [20, 20] })
    } else {
      map.setView([lat, lng], 13)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lat, lng])

  // Reage a mudança do raio.
  useEffect(() => {
    const circle = circleRef.current
    const map = mapRef.current
    if (!circle || !map) return
    circle.setRadius(raioKm * 1000)
    map.fitBounds(circle.getBounds(), { padding: [20, 20] })
  }, [raioKm])

  return (
    <div
      ref={containerRef}
      className="h-56 w-full rounded-qe-md overflow-hidden border border-qe-gray-200 z-0"
      style={{ background: '#e5e7eb' }}
    />
  )
}
