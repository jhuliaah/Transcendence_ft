import type { WebSocket } from 'ws';
import type { ErrorCode, ServerMessage } from '../../chat/types';

// WebSocket.OPEN. Written as a number so this file does not load `ws` at runtime: routes
// import the chat through here, and their unit tests run with browser conditions.
const OPEN = 1;

const CLIENT_ERROR_MESSAGES: Record<Exclude<ErrorCode, 'server_error'>, string> = {
  binary_not_allowed: 'O chat aceita apenas mensagens de texto.',
  too_large: 'A mensagem é grande demais.',
  not_json: 'A mensagem não está no formato esperado.',
  unknown_type: 'Tipo de mensagem desconhecido.',
  bad_community: 'Comunidade inválida.',
  bad_event: 'O evento não está no formato esperado.',
  bad_kind: 'Tipo de evento não aceito.',
  bad_tags: 'As tags do evento são inválidas.',
  missing_community: 'Falta a tag da comunidade.',
  bad_reply_tag: 'A resposta aponta para um evento inválido.',
  empty_content: 'A mensagem está vazia.',
  content_too_long: 'A mensagem passou do limite de caracteres.',
  not_member: 'Você não é membro desta comunidade.',
  bad_reply: 'A mensagem respondida não existe nesta comunidade.',
  rate_limited: 'Muitas mensagens seguidas. Espere um pouco.'
};

export function sendToClient(socket: WebSocket, message: ServerMessage): void {
  if (socket.readyState !== OPEN) return;

  try {
    socket.send(JSON.stringify(message), (error) => {
      if (error) console.warn('[chat] send failed:', error.message);
    });
  } catch (error) {
    // The connection closed in the middle: never let it reach the caller.
    console.warn('[chat] send failed:', error);
  }
}

// Client errors explain the reason; server errors only say "try again" and the details go to
// the log, never to the client.
export function sendError(socket: WebSocket, code: ErrorCode, ref?: string, cause?: unknown): void {
  if (code === 'server_error') console.error('[chat] server error:', cause);

  const message =
    code === 'server_error' ? 'Algo deu errado. Tente de novo.' : CLIENT_ERROR_MESSAGES[code];

  sendToClient(socket, { type: 'error', code, message, ...(ref !== undefined && { ref }) });
}
