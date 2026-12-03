#!/usr/bin/env bash
# Cria as labels que faltaram e aplica em cada issue já criada (busca por título).
#
# Uso:
#   ./fix-labels.sh                # dentro da pasta do repo
#   ./fix-labels.sh dono/repo      # apontando pra fora da pasta

set -euo pipefail

REPO_FLAG=()
if [ "${1:-}" != "" ]; then
  REPO_FLAG=(--repo "$1")
fi

# label|cor (hex sem #)
labels=(
  "auth|1D76DB"
  "front|C2E0C6"
  "comunidade|0E8A16"
  "propostas|CF9612"
  "tarefas|D93F0B"
  "github|24292E"
  "notificacoes|BFD4F2"
  "institucional|E4E669"
  "infra|5319E7"
)

echo "== Criando labels =="
for entry in "${labels[@]}"; do
  name="${entry%%|*}"
  color="${entry#*|}"
  gh label create "${REPO_FLAG[@]}" "$name" --color "$color" 2>/dev/null \
    && echo "criada: $name" \
    || echo "já existia (ou falhou, ok seguir): $name"
done

# label|título — mesma lista do create-issues.sh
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

echo ""
echo "== Baixando todas as issues (uma vez, sem usar busca) =="
all_issues=$(gh issue list "${REPO_FLAG[@]}" --state all --limit 300 --json number,title)

echo ""
echo "== Aplicando labels nas issues existentes =="
for entry in "${issues[@]}"; do
  label="${entry%%|*}"
  title="${entry#*|}"
  number=$(echo "$all_issues" | jq -r --arg t "$title" '.[] | select(.title == $t) | .number' | head -n1)
  if [ -z "$number" ]; then
    echo "NÃO ENCONTRADA: $title"
    continue
  fi
  gh issue edit "${REPO_FLAG[@]}" "$number" --add-label "$label" \
    && echo "#$number [$label] $title" \
    || echo "falhou #$number ($label)"
done

echo "Pronto."
