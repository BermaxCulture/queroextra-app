-- Consolida as policies do bucket company-docs nas versoes por dono
-- (foldername[1] = auth.uid()) ou admin, removendo as legadas redundantes.
drop policy if exists "Autenticados podem enviar documentos" on storage.objects;
drop policy if exists "Usuário atualiza próprios documentos" on storage.objects;
drop policy if exists "Usuário deleta próprios documentos" on storage.objects;
drop policy if exists "Usuário lê próprios documentos" on storage.objects;
