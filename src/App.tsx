import { useEffect } from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { ToastProvider } from '@/components/ui'
import { AuthProvider } from '@/contexts/AuthContext'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import { GuestRoute } from '@/components/GuestRoute'

// Páginas Públicas
import LandingPage from '@/pages/LandingPage'
import ParaFreelancers from '@/pages/ParaFreelancers'
import ParaEmpresas from '@/pages/ParaEmpresas'
import LoginPage from '@/pages/auth/LoginPage'
import RedefinirSenhaPage from '@/pages/auth/RedefinirSenhaPage'
import CadastroPage from '@/pages/auth/CadastroPage'
import CadastroEmpresaEtapa1Page from '@/pages/auth/CadastroEmpresaEtapa1Page'
import VerificarEmailPage from '@/pages/auth/VerificarEmailPage'
import EmailConfirmadoPage from '@/pages/auth/EmailConfirmadoPage'
// Etapa de documentos da empresa desativada (cadastro sem validacao de documentos).
// import CadastroEmpresaEtapa2Page from '@/pages/auth/CadastroEmpresaEtapa2Page'
import EmpresaAguardandoPage from '@/pages/empresa/EmpresaAguardandoPage'
import { EmpresaRouteGuard } from '@/components/empresa/EmpresaRouteGuard'
import StylesPage from '@/pages/styles/StylesPage'
import TermosDeUso from '@/pages/TermosDeUso'
import Privacidade from '@/pages/Privacidade'
import Documentacao from '@/pages/Documentacao'

// Páginas Privadas
import ContratanteHome from '@/pages/contratante/ContratanteHome'
import ExtrasHome from '@/pages/extras/ExtrasHome'
import AdminDashboard from '@/pages/admin/AdminDashboard'
import AdminLoginPage from '@/pages/admin/AdminLoginPage'
import ValidarEmpresas from '@/pages/admin/ValidarEmpresas'
import AdminUsuarios from '@/pages/admin/AdminUsuarios'
import AdminFinancas from '@/pages/admin/AdminFinancas'
import RepassesPage from '@/pages/admin/RepassesPage'
import AdminLayout from '@/pages/admin/AdminLayout'

function ScrollToTop() {
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return null
}

function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <Router>
          <ScrollToTop />
          <Routes>
            {/* --- ROTAS PÚBLICAS --- */}
            <Route path="/" element={<GuestRoute><LandingPage /></GuestRoute>} />
            <Route path="/para-freelancers" element={<GuestRoute><ParaFreelancers /></GuestRoute>} />
            <Route path="/para-empresas" element={<GuestRoute><ParaEmpresas /></GuestRoute>} />
            
            {/* Login e Cadastro protegidos para convidados apenas */}
            <Route path="/login" element={<GuestRoute><LoginPage /></GuestRoute>} />
            {/* Sem GuestRoute: a etapa de código já autentica o usuário (sessão de
                recovery) antes de ele trocar a senha — GuestRoute o expulsaria daqui. */}
            <Route path="/redefinir-senha" element={<RedefinirSenhaPage />} />
            <Route path="/cadastro" element={<GuestRoute><CadastroPage /></GuestRoute>} />
            <Route path="/cadastro/empresa" element={<GuestRoute><CadastroEmpresaEtapa1Page /></GuestRoute>} />
            <Route path="/verificar-email" element={<VerificarEmailPage />} />
            <Route path="/email-confirmado" element={<EmailConfirmadoPage />} />
            {/* Etapa de documentos da empresa desativada (cadastro sem validacao de documentos).
            <Route
              path="/cadastro/empresa/documentos"
              element={<CadastroEmpresaEtapa2Page />}
            />
            */}

            <Route path="/styles" element={<StylesPage />} />
            <Route path="/termos" element={<TermosDeUso />} />
            <Route path="/privacidade" element={<Privacidade />} />
            <Route path="/documentacao" element={<Documentacao />} />

            {/* --- ROTAS PRIVADAS (PROTEGIDAS) --- */}
            
            {/* Empresa — aguardando aprovação (documentos já enviados) */}
            <Route
              path="/empresa/aguardando"
              element={
                <ProtectedRoute allowedRole="empresa">
                  <EmpresaAguardandoPage />
                </ProtectedRoute>
              }
            />

            {/* Área do Contratante (Empresa aprovada) */}
            <Route
              path="/empresa/*"
              element={
                <ProtectedRoute allowedRole="empresa">
                  <EmpresaRouteGuard>
                    <ContratanteHome />
                  </EmpresaRouteGuard>
                </ProtectedRoute>
              }
            />

            {/* Área dos Extras (Freelancer) */}
            <Route 
              path="/extras/*"
              element={
                <ProtectedRoute allowedRole="freelancer">
                  <ExtrasHome />
                </ProtectedRoute>
              } 
            />

            {/* Área Administrativa */}
            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRole="admin" loginPath="/admin/login">
                  <AdminLayout>
                    <AdminDashboard />
                  </AdminLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/empresas-pendentes"
              element={
                <ProtectedRoute allowedRole="admin" loginPath="/admin/login">
                  <AdminLayout>
                    <ValidarEmpresas />
                  </AdminLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/usuarios"
              element={
                <ProtectedRoute allowedRole="admin" loginPath="/admin/login">
                  <AdminLayout>
                    <AdminUsuarios />
                  </AdminLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/financas"
              element={
                <ProtectedRoute allowedRole="admin" loginPath="/admin/login">
                  <AdminLayout>
                    <AdminFinancas />
                  </AdminLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/repasses"
              element={
                <ProtectedRoute allowedRole="admin" loginPath="/admin/login">
                  <AdminLayout>
                    <RepassesPage />
                  </AdminLayout>
                </ProtectedRoute>
              }
            />

            {/* Fallback: Se não encontrar a rota, volta para a Landing Page */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Router>
      </ToastProvider>
    </AuthProvider>
  )
}

export default App
