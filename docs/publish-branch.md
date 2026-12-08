# Publicar uma branch de trabalho

Na branch da fase atual, adicione ao staging os arquivos revisados e confira `git diff --cached`. Depois de corrigir os achados e registrar o resultado da revisão, execute:

```bash
pnpm publish:branch --reviewed "feat: descreva a entrega"
```

O comando exige uma branch de trabalho e o staging completo. Ele confere o diff, instala as dependências com lockfile congelado e roda `pnpm verify`, que reúne formatação, lint, checagem de tipos, build e testes. Se a branch ou o conteúdo preparado mudar durante a validação, repita a revisão antes de executar o comando novamente.

Com as verificações concluídas, o comando cria o commit e envia a branch para `origin`. Se apenas o envio falhar, o commit permanece local. Corrija a causa e execute `git push -u origin <branch>` para publicar o commit existente.

O GitHub Actions roda `pnpm verify` em pushes para `feat/**` e `main` e em pull requests. Abra a PR com o template do projeto após a publicação e aguarde a validação da fase antes de avançar.
