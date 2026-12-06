// Faixas de experiência mostradas na etapa de perfil do freelancer (pós-login).
// O value é o que fica salvo em freelancers.anos_experiencia.
export const EXPERIENCIA_OPTIONS = [
  { value: 'menos_1', label: 'Menos de 1 ano' },
  { value: '1_3', label: '1 a 3 anos' },
  { value: '3_5', label: '3 a 5 anos' },
  { value: 'mais_5', label: 'Mais de 5 anos' },
] as const

export type ExperienciaValor = (typeof EXPERIENCIA_OPTIONS)[number]['value']

// Limites do raio de atendimento (km).
export const RAIO_MIN_KM = 1
export const RAIO_MAX_KM = 50
export const RAIO_DEFAULT_KM = 10
