import { supabase } from '../supabaseClient';
import { PENDING_MEDIA_SUBMISSIONS, AUTH_SESSION, notifyState, showToast, logActivity } from '../store/app.store';
import type { PendingMediaSubmission } from '../types';
import { isSafeHttpUrl } from '../utils/url';

const normalize = (row: any): PendingMediaSubmission => ({
  id: row.id,
  eventId: row.event_id,
  authorName: row.author_name,
  email: row.email,
  url: row.url,
  type: row.type,
  message: row.message,
  status: row.status,
  createdAt: row.created_at,
});

export const syncCommunityMedia = async () => {
  const { data, error } = await supabase
    .from('community_media_submissions')
    .select('*')
    .order('created_at', { ascending: false });
  if (error || !data) return;
  PENDING_MEDIA_SUBMISSIONS.length = 0;
  PENDING_MEDIA_SUBMISSIONS.push(...data.map(normalize));
  notifyState();
};

export const submitCommunityMedia = async (
  submission: Omit<PendingMediaSubmission, 'id' | 'createdAt' | 'status'>
): Promise<PendingMediaSubmission | null> => {
  if (!isSafeHttpUrl(submission.url)) {
    showToast('URL inválida. Use apenas HTTP ou HTTPS.', 'error');
    return null;
  }

  const id = crypto.randomUUID();
  const payload = {
    id,
    event_id: submission.eventId,
    author_name: submission.authorName,
    email: submission.email,
    url: submission.url,
    type: submission.type,
    message: submission.message,
  };

  // Visitante nao tem policy de SELECT (memorias nascem pendentes), entao o insert
  // nao pode pedir a linha de volta: o id e gerado aqui e o retorno e montado local.
  const { error } = await supabase
    .from('community_media_submissions')
    .insert([payload]);

  if (error) {
    if (import.meta.env.DEV) console.error('submitCommunityMedia error:', error);
    showToast('Erro ao enviar mídia.', 'error');
    return null;
  }

  const normalized = normalize({
    ...payload,
    status: 'pending',
    created_at: new Date().toISOString(),
  });
  PENDING_MEDIA_SUBMISSIONS.push(normalized);
  logActivity('Submissão de mídia', submission.authorName);
  notifyState();
  return normalized;
};
