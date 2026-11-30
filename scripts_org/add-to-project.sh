#!/usr/bin/env bash
# Cria (se não existir) o Project "Arenium Lite" com visão Kanban e adiciona
# as 31 issues do repo nele.
#
# Requisito: escopo "project" autorizado no gh (rode uma vez, se ainda não fez):
#   gh auth refresh -s project --hostname github.com
#
# Uso:
#   ./add-to-project.sh
#   ./add-to-project.sh dono repo "Nome do Project"

set -euo pipefail

OWNER="${1:-jhuliaah}"
REPO="${2:-Transcendence_ft}"
TITLE="${3:-Arenium Lite}"

echo "== Procurando project '$TITLE' em $OWNER =="
NUMBER=$(gh project list --owner "$OWNER" --format json \
  --jq ".projects[] | select(.title == \"$TITLE\") | .number" | head -n1)

if [ -z "$NUMBER" ]; then
  echo "Não existe ainda, criando..."
  NUMBER=$(gh project create --owner "$OWNER" --title "$TITLE" --format json --jq ".number")
  echo "Criado project #$NUMBER"
else
  echo "Já existe: project #$NUMBER"
fi

echo ""
echo "== Adicionando as issues de $OWNER/$REPO no project #$NUMBER =="

total=$(gh issue list --repo "$OWNER/$REPO" --state all --limit 300 --json number --jq 'length')
echo "Encontradas $total issues no repositório."

for n in $(gh issue list --repo "$OWNER/$REPO" --state all --limit 300 --json number --jq '.[].number'); do
  url="https://github.com/$OWNER/$REPO/issues/$n"
  gh project item-add "$NUMBER" --owner "$OWNER" --url "$url" \
    && echo "adicionada: #$n" \
    || echo "falhou: #$n (talvez já esteja no project)"
done

echo ""
echo "Pronto. Abra em: https://github.com/users/$OWNER/projects/$NUMBER"
echo "Lá, clique em 'Board' na barra de views pra ver o Kanban (se ainda não estiver nessa view por padrão)."
