import { supabase } from '@/lib/supabase'

// Busca nome + avatar das empresas para exibir nas telas do freelancer,
// via RPC get_company_cards.
export interface CompanyCard {
  company_id: string
  profile_id: string
  nome: string
  avatar_url: string | null
}

export async function fetchCompanyCardMap(
  companyIds: (string | null | undefined)[],
): Promise<Record<string, CompanyCard>> {
  const ids = [...new Set(companyIds.filter((x): x is string => Boolean(x)))]
  if (ids.length === 0) return {}
  const { data, error } = await supabase.rpc('get_company_cards', { p_ids: ids })
  if (error || !data) return {}
  const map: Record<string, CompanyCard> = {}
  for (const row of data as CompanyCard[]) {
    map[row.company_id] = row
  }
  return map
}
