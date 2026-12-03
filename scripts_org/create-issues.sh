#!/usr/bin/env bash
# Cria as issues do Arenium Lite no GitHub a partir de arenium-lite-features.md
#
# Uso:
#   ./create-issues.sh                       # roda dentro da pasta do repo já clonado
#   ./create-issues.sh dono/repo              # aponta pra um repo sem precisar estar na pasta
#
# Requisitos: `gh` instalado e autenticado (gh auth login — ver instruções abaixo).

set -euo pipefail

REPO_FLAG=()
if [ "${1:-}" != "" ]; then
  REPO_FLAG=(--repo "$1")
fi

# Formato de cada linha: "label|título da issue"
issues=(
  "auth|Cadastro e login por e-mail/senha"
  "auth|Login com Google (OAuth)"
  "auth|Completar perfil (nome + e-mail)"
  "front|Perfil do usuário (nome, e-mail, avatar)"

  "comunidade|Chat em tempo real (WebSocket)"
  "comunidade|Entrada por convite ou solicitação aprovada pelo admin"
  "comunidade|Perfil da comunidade - aba Sobre (regras em linguagem simples)"
  "comunidade|Perfil da comunidade - aba Membros"
  "comunidade|Perfil da comunidade - aba Admin (aprovar/recusar solicitações)"
  "comunidade|Moderação: remover mensagem ou membro"
  "comunidade|Regras da comunidade versionadas (append-only, fixas após criação)"

  "propostas|Criação de proposta (wizard 2 passos)"
  "propostas|Cartão de proposta fixado no chat"
  "propostas|Votação Sim/Não (um voto por pessoa, imutável)"
  "propostas|Ciclo de status da proposta (Rascunho -> Votação -> Aprovada/Rejeitada/Expirada -> Execução -> Concluída/Cancelada)"
  "propostas|Cálculo de resultado por função pura (quórum + limiar do ruleset vigente)"
  "propostas|Barra de progresso de quórum e votos"
  "propostas|Thread de discussão na proposta"

  "tarefas|Lista de tarefas na proposta (título, stack, % participação)"
  "tarefas|Inscrição por tarefa (não pela proposta inteira)"
  "tarefas|Aceitar/recusar inscrições por tarefa"
  "tarefas|Validação: soma das % de participação = 100%"

  "github|Vínculo manual da tarefa com Issue existente no GitHub"
  "github|Leitura da coluna do card (API GitHub, somente leitura)"
  "github|Mapeamento coluna -> % de conclusão"

  "notificacoes|Lista de notificações in-app (proposta aberta, votação encerrada, inscrição aceita/recusada)"

  "institucional|Página de Política de Privacidade e Termos de Serviço"

  "infra|Setup TypeScript + SvelteKit (front e back)"
  "infra|Setup Prisma + PostgreSQL"
  "infra|Docker Compose (app + nginx + postgres) - deploy com um comando"
  "infra|Log de eventos append-only"
)

echo "Vou criar ${#issues[@]} issues. Ctrl+C agora se quiser cancelar."
sleep 2

for entry in "${issues[@]}"; do
  label="${entry%%|*}"
  title="${entry#*|}"
  echo "-> [$label] $title"
  gh issue create "${REPO_FLAG[@]}" \
    --title "$title" \
    --body "Extraído de arenium-lite-features.md." \
    --label "$label" || echo "   (falhou - talvez a label '$label' não exista no repo ainda; crie com: gh label create $label)"
done

echo "Pronto."
