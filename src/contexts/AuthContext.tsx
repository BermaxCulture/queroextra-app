import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react'
import type { User, Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'

interface Profile {
  id: string
  nome: string
  email: string
  tipo: 'freelancer' | 'empresa' | 'admin'
  status: string
  avatar_url?: string | null
  celular?: string | null
  cep?: string | null
  rua?: string | null
  numero?: string | null
  complemento?: string | null
  bairro?: string | null
  cidade?: string | null
  estado?: string | null
}

export interface Company {
  id: string
  profile_id: string
  cnpj_cpf: string | null
  area: string | null
  documento_url: string[] | null
  status: 'pendente' | 'aprovado' | 'rejeitado' | 'bloqueado'
  is_test_account: boolean
}

export interface Freelancer {
  id: string
  profile_id: string
  habilidades: string[] | null
  habilidades_outros: string | null
  anos_experiencia: string | null
  valor_hora: number | null
  raio_km: number | null
  perfil_completo_at: string | null
  validapay_onboarding_status: 'em_analise' | 'aprovado' | 'rejeitado' | null
  validapay_form_id: string | null
  validapay_url_documentscopy: string | null
  validapay_documents_received_at: string | null
  validapay_approval_seen_at: string | null
  // Carregados sob demanda pelo proprio dono quando a tela precisa
  // (ex.: chave PIX via get_my_pix na Carteira); nao ficam no contexto.
  cpf?: string | null
  latitude?: number | null
  longitude?: number | null
  validapay_account_number?: string | null
  pix_key?: string | null
  pix_key_type?: 'cpf' | 'telefone' | 'email' | 'chave_aleatoria' | null
}

interface AuthContextType {
  user: User | null
  session: Session | null
  profile: Profile | null
  company: Company | null
  freelancer: Freelancer | null
  loading: boolean
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
  refreshCompany: () => Promise<void>
  refreshFreelancer: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [company, setCompany] = useState<Company | null>(null)
  const [freelancer, setFreelancer] = useState<Freelancer | null>(null)
  const [loading, setLoading] = useState(true)
  const initializedRef = useRef(false)
  const loadedUserIdRef = useRef<string | null>(null)

  const fetchProfile = useCallback(async (userId: string) => {
    if (import.meta.env.DEV) console.log('[AuthContext] fetchProfile: iniciando busca...', userId)
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single()

      if (error) throw error
      if (import.meta.env.DEV) console.log('[AuthContext] fetchProfile: perfil carregado com sucesso.', data)
      setProfile(data)
      return data
    } catch (error: any) {
      console.error('[AuthContext] fetchProfile: erro ao buscar perfil:', {
        message: error?.message,
        details: error?.details,
        hint: error?.hint,
        code: error?.code,
        raw: error
      })
      setProfile(null)
      return null
    }
  }, [])

  const fetchCompany = useCallback(async (userId: string) => {
    if (import.meta.env.DEV) console.log('[AuthContext] fetchCompany: iniciando busca...', userId)
    try {
      const { data, error } = await supabase
        .from('companies')
        .select('*')
        .eq('profile_id', userId)
        .maybeSingle()

      if (error) throw error
      if (import.meta.env.DEV) console.log('[AuthContext] fetchCompany: empresa carregada com sucesso.', data)
      setCompany(data)
      return data
    } catch (error: any) {
      console.error('[AuthContext] fetchCompany: erro ao buscar empresa:', {
        message: error?.message,
        details: error?.details,
        hint: error?.hint,
        code: error?.code,
        raw: error
      })
      setCompany(null)
      return null
    }
  }, [])

  const fetchFreelancer = useCallback(async (userId: string) => {
    if (import.meta.env.DEV) console.log('[AuthContext] fetchFreelancer: iniciando busca...', userId)
    try {
      const { data, error } = await supabase
        .from('freelancers')
        .select('id, profile_id, habilidades, habilidades_outros, stripe_account_id, created_at, bio, ocupacao, anos_experiencia, valor_hora, raio_km, perfil_completo_at, validapay_form_id, validapay_onboarding_status, validapay_url_documentscopy, validapay_proposal_id, validapay_documents_received_at, validapay_approval_seen_at')
        .eq('profile_id', userId)
        .maybeSingle()

      if (error) throw error
      if (import.meta.env.DEV) console.log('[AuthContext] fetchFreelancer: freelancer carregado com sucesso.', data)
      setFreelancer(data)
      return data
    } catch (error: any) {
      console.error('[AuthContext] fetchFreelancer: erro ao buscar freelancer:', {
        message: error?.message,
        details: error?.details,
        hint: error?.hint,
        code: error?.code,
        raw: error
      })
      setFreelancer(null)
      return null
    }
  }, [])

  const loadUserData = useCallback(async (userId: string) => {
    if (import.meta.env.DEV) console.log('[AuthContext] loadUserData: iniciando carregamento de dados...', userId)
    const profileData = await fetchProfile(userId)
    if (import.meta.env.DEV) console.log('[AuthContext] loadUserData: resultado de fetchProfile:', profileData?.tipo)
    if (profileData?.tipo === 'empresa') {
      await fetchCompany(userId)
      setFreelancer(null)
    } else if (profileData?.tipo === 'freelancer') {
      await fetchFreelancer(userId)
      setCompany(null)
    } else {
      if (import.meta.env.DEV) console.log('[AuthContext] loadUserData: tipo de perfil desconhecido ou nulo, limpando estados.')
      setCompany(null)
      setFreelancer(null)
    }
    if (import.meta.env.DEV) console.log('[AuthContext] loadUserData: finalizado.')
  }, [fetchProfile, fetchCompany, fetchFreelancer])

  useEffect(() => {
    // getSession() garante a inicialização mesmo no StrictMode do React (dupla montagem de efeitos).
    // A flag initializedRef impede que onAuthStateChange concorra com getSession() em andamento.
    supabase.auth.getSession()
      .then(async ({ data: { session } }) => {
        setSession(session)
        setUser(session?.user ?? null)
        if (session?.user) {
          try {
            await loadUserData(session.user.id)
            loadedUserIdRef.current = session.user.id
          } finally {
            initializedRef.current = true
            setLoading(false)
          }
        } else {
          initializedRef.current = true
          setLoading(false)
        }
      })
      .catch(() => {
        initializedRef.current = true
        setLoading(false)
      })

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (import.meta.env.DEV) console.log(`[AuthContext] onAuthStateChange — evento: ${event}, session: ${!!session}`)

      // Aguarda getSession() terminar antes de processar qualquer evento
      if (!initializedRef.current) return
      // INITIAL_SESSION já foi tratado pelo getSession() acima.
      // TOKEN_REFRESHED não requer re-fetch do perfil.
      if (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') return

      if (session?.user) {
        setSession(session)
        setUser(session.user)
        if (event === 'SIGNED_IN' && loadedUserIdRef.current !== session.user.id) {
          loadedUserIdRef.current = session.user.id
          loadUserData(session.user.id)
        }
      } else {
        loadedUserIdRef.current = null
        setSession(null)
        setUser(null)
        setProfile(null)
        setCompany(null)
        setFreelancer(null)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  const signOut = async () => {
    await supabase.auth.signOut()
    setProfile(null)
    setCompany(null)
    setFreelancer(null)
  }

  const refreshProfile = async () => {
    if (user) await fetchProfile(user.id)
  }

  const refreshCompany = async () => {
    if (user) await fetchCompany(user.id)
  }

  const refreshFreelancer = async () => {
    if (user) await fetchFreelancer(user.id)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        company,
        freelancer,
        loading,
        signOut,
        refreshProfile,
        refreshCompany,
        refreshFreelancer,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth deve ser usado dentro de um AuthProvider')
  }
  return context
}
