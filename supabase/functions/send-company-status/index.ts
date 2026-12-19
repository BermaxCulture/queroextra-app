import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const RESEND_KEY = Deno.env.get('RESEND_API_KEY')!
const FROM_EMAIL = Deno.env.get('RESEND_FROM_EMAIL') ?? 'QueroExtra <noreply@queroextra.app.br>'

// Escapa valores controlados pelo usuario antes de interpolar no HTML do e-mail
function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function htmlAprovado(nome: string): string {
  return `<!DOCTYPE html>
<html>
  <head>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;600;700&display=swap" rel="stylesheet" />
  </head>
  <body style="margin:0;padding:32px 16px;background-color:#F7F7F7;-webkit-font-smoothing:antialiased;">
    <div style="font-family:'DM Sans',Arial,sans-serif;max-width:600px;margin:0 auto;background-color:#FFFFFF;border:1px solid #E5E5E5;border-radius:12px;overflow:hidden;color:#1A1A1A;box-shadow:0 2px 8px rgba(0,0,0,0.05);">
      <div style="background-color:#111111;padding:32px 20px;text-align:center;">
        <h1 style="margin:0;font-size:32px;font-weight:700;letter-spacing:-1px;">
          <span style="color:#FFFFFF;">Quero</span><span style="color:#F5C000;">Extra</span>
        </h1>
      </div>
      <div style="padding:40px 24px;text-align:center;">
        <div style="width:56px;height:56px;background-color:#E6F7EE;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;margin-bottom:24px;">
          <span style="font-size:28px;">✅</span>
        </div>
        <h2 style="margin:0 0 16px;font-size:20px;font-weight:700;color:#1A1A1A;letter-spacing:-0.3px;">Parabéns, ${nome}!</h2>
        <p style="font-size:15px;line-height:1.6;color:#444444;margin:0 0 24px;">Sua empresa foi <strong>aprovada</strong> no QueroExtra. Agora você pode publicar vagas e contratar os melhores profissionais para o seu negócio.</p>
        <div style="background-color:#E6F7EE;border-radius:10px;padding:16px 20px;margin:0 0 32px;text-align:left;border-left:4px solid #1A9E5C;">
          <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#1A7A47;text-transform:uppercase;letter-spacing:0.5px;">Próximos passos</p>
          <p style="margin:0;font-size:14px;line-height:1.6;color:#444444;">Acesse a plataforma, complete o perfil da sua empresa e publique sua primeira vaga!</p>
        </div>
        <p style="font-size:13px;color:#999999;margin:0;">Bem-vindo à plataforma! — Equipe QueroExtra</p>
      </div>
      <div style="border-top:1px solid #E5E5E5;padding:20px 24px;text-align:center;">
        <p style="margin:0;font-size:12px;color:#999999;">Quero Extra — Marketplace de Freelancers para Food Service</p>
      </div>
    </div>
  </body>
</html>`
}

function htmlRejeitado(nome: string, motivo: string): string {
  const motivoBlock = motivo
    ? `<div style="background-color:#FDECEA;border-radius:10px;padding:16px 20px;margin:0 0 24px;text-align:left;border-left:4px solid #D93025;"><p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#D93025;text-transform:uppercase;letter-spacing:0.5px;">Motivo</p><p style="margin:0;font-size:14px;line-height:1.6;color:#444444;">${motivo}</p></div>`
    : ''
  return `<!DOCTYPE html>
<html>
  <head>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;600;700&display=swap" rel="stylesheet" />
  </head>
  <body style="margin:0;padding:32px 16px;background-color:#F7F7F7;-webkit-font-smoothing:antialiased;">
    <div style="font-family:'DM Sans',Arial,sans-serif;max-width:600px;margin:0 auto;background-color:#FFFFFF;border:1px solid #E5E5E5;border-radius:12px;overflow:hidden;color:#1A1A1A;box-shadow:0 2px 8px rgba(0,0,0,0.05);">
      <div style="background-color:#111111;padding:32px 20px;text-align:center;">
        <h1 style="margin:0;font-size:32px;font-weight:700;letter-spacing:-1px;">
          <span style="color:#FFFFFF;">Quero</span><span style="color:#F5C000;">Extra</span>
        </h1>
      </div>
      <div style="padding:40px 24px;text-align:center;">
        <div style="width:56px;height:56px;background-color:#FDECEA;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;margin-bottom:24px;">
          <span style="font-size:28px;">❌</span>
        </div>
        <h2 style="margin:0 0 16px;font-size:20px;font-weight:700;color:#1A1A1A;letter-spacing:-0.3px;">Atualização sobre seu cadastro</h2>
        <p style="font-size:15px;line-height:1.6;color:#444444;margin:0 0 24px;">Olá, <strong>${nome}</strong>. Infelizmente o cadastro da sua empresa <strong>não foi aprovado</strong> neste momento.</p>
        ${motivoBlock}
        <p style="font-size:15px;line-height:1.6;color:#444444;margin:0 0 32px;">Se tiver dúvidas ou quiser corrigir as informações enviadas, entre em contato com nosso suporte.</p>
        <p style="font-size:13px;color:#999999;margin:0;">Atenciosamente, — Equipe QueroExtra</p>
      </div>
      <div style="border-top:1px solid #E5E5E5;padding:20px 24px;text-align:center;">
        <p style="margin:0;font-size:12px;color:#999999;">Quero Extra — Marketplace de Freelancers para Food Service</p>
      </div>
    </div>
  </body>
</html>`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // Apenas administradores podem disparar estes e-mails
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      {
        global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
        auth: { persistSession: false },
      },
    )
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return new Response(
        JSON.stringify({ error: 'nao autenticado' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }
    const { data: perfil } = await supabase
      .from('profiles')
      .select('tipo')
      .eq('id', user.id)
      .maybeSingle()
    if (perfil?.tipo !== 'admin') {
      return new Response(
        JSON.stringify({ error: 'acesso negado' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const { email, nome, status, motivo } = await req.json()

    if (!email || !nome || !status) {
      return new Response(
        JSON.stringify({ error: 'Campos obrigatórios: email, nome, status' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const subject = status === 'aprovado'
      ? '✅ Sua empresa foi aprovada no QueroExtra!'
      : 'Atualização sobre o cadastro da sua empresa — QueroExtra'

    const html = status === 'aprovado'
      ? htmlAprovado(esc(nome))
      : htmlRejeitado(esc(nome), esc(motivo ?? ''))

    const emailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: FROM_EMAIL, to: [email], subject, html }),
    })

    const resendBody = await emailRes.text()

    if (!emailRes.ok) {
      console.error(`[send-company-status] Resend ${emailRes.status}: ${resendBody}`)
      return new Response(
        JSON.stringify({ error: `Resend ${emailRes.status}: ${resendBody}` }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    console.log(`[send-company-status] OK — ${status} → ${email} — ${resendBody}`)
    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro desconhecido'
    console.error('[send-company-status]', message)
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
