# Implantação sem Azure

Para uma primeira demonstração do TCC, a opção candidata é hospedar o Next.js na Vercel, a API Node.js no Render e usar PostgreSQL gerenciado. A escolha do banco deve considerar a data da apresentação e a política de retenção. A modalidade gratuita do Render Postgres expira após 30 dias, e a API gratuita pode adormecer após inatividade. [Monorepos na Vercel](https://vercel.com/docs/monorepos) · [Limites dos serviços gratuitos do Render](https://render.com/docs/free)

Na etapa de implantação, manter a instalação do monorepo na raiz para resolver dependências compartilhadas e selecionar o workspace correspondente em cada serviço. Usar HTTPS e avaliar o encaminhamento de `/api` pela origem da interface para manter a sessão no mesmo domínio. Testar callbacks OIDC, propagação de cookies e renovação de sessão em um ambiente de prévia. [Rewrites da Vercel](https://vercel.com/docs/routing/rewrites)

Antes da apresentação, confirmar os limites dos planos escolhidos, executar migrações em banco dedicado, carregar dados sintéticos e testar importação e painel. Configurar segredos somente nas plataformas de hospedagem. A implantação será feita quando houver componentes executáveis e um fluxo de demonstração.
