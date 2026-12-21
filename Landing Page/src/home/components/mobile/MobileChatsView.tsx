import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Loader2,
  MessageCircle,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import {
  fetchConversationMessages,
  fetchConversations,
  openConversationForExchange,
  openConversationForPeer,
  sendConversationMessage,
} from '../../services/onpayApi';
import { getSupabaseClient } from '../../services/supabaseClient';
import type { ChatConversation, ChatExchangeSummary, ChatMessage } from '../../types/onpay';
import { formatInr } from '../../utils/geo';
import { UserAvatar } from '../UserAvatar';

interface MobileChatsViewProps {
  initialExchangeId?: string | null;
  onClearInitialExchange?: () => void;
  initialPeerUserId?: string | null;
  onClearInitialPeer?: () => void;
}

function formatMessageTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const MobileChatsView: React.FC<MobileChatsViewProps> = ({
  initialExchangeId = null,
  onClearInitialExchange,
  initialPeerUserId = null,
  onClearInitialPeer,
}) => {
  const { user } = useAuth();
  const { t } = useTranslation();

  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [exchanges, setExchanges] = useState<ChatExchangeSummary[]>([]);
  const [canSend, setCanSend] = useState(true);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = useCallback(async () => {
    try {
      const list = await fetchConversations();
      setConversations(list);
      setError(null);
      return list;
    } catch (err) {
      setError(err instanceof Error ? err.message : t('chat.loadFailed'));
      return [];
    } finally {
      setLoadingList(false);
    }
  }, [t]);

  const loadMessages = useCallback(
    async (convId: string) => {
      setLoadingMessages(true);
      try {
        const res = await fetchConversationMessages(convId);
        setMessages(res.messages);
        setExchanges(res.exchanges ?? []);
        setCanSend(res.canSend);
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c))
        );
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : t('chat.loadMessagesFailed'));
      } finally {
        setLoadingMessages(false);
      }
    },
    [t]
  );

  useEffect(() => {
    let active = true;
    (async () => {
      if (initialPeerUserId) {
        try {
          const convId = await openConversationForPeer(initialPeerUserId);
          if (!active) return;
          await loadConversations();
          if (!active) return;
          setSelectedId(convId);
          onClearInitialPeer?.();
          return;
        } catch (err) {
          if (active) {
            setError(err instanceof Error ? err.message : t('chat.loadFailed'));
          }
        }
      }
      if (initialExchangeId) {
        try {
          const convId = await openConversationForExchange(initialExchangeId);
          if (!active) return;
          await loadConversations();
          if (!active) return;
          setSelectedId(convId);
          onClearInitialExchange?.();
          return;
        } catch (err) {
          if (active) {
            setError(err instanceof Error ? err.message : t('chat.loadFailed'));
          }
        }
      }
      await loadConversations();
    })();
    return () => {
      active = false;
    };
  }, [initialExchangeId, initialPeerUserId, loadConversations, onClearInitialExchange, onClearInitialPeer, t]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    loadMessages(selectedId);
  }, [selectedId, loadMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !user?.id) return;

    const userChannel = supabase
      .channel(`onpay:chat:user:${user.id}`)
      .on('broadcast', { event: 'new_message' }, () => {
        loadConversations();
      })
      .subscribe();

    const convChannel = selectedId
      ? supabase
          .channel(`onpay:chat:conv:${selectedId}`)
          .on('broadcast', { event: 'new_message' }, () => {
            loadMessages(selectedId);
            loadConversations();
          })
          .subscribe()
      : null;

    return () => {
      supabase.removeChannel(userChannel);
      if (convChannel) {
        supabase.removeChannel(convChannel);
      }
    };
  }, [user?.id, selectedId, loadConversations, loadMessages]);

  const activeConversation = conversations.find((c) => c.id === selectedId) ?? null;

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedId || sending || !canSend) return;
    const trimmed = draft.trim();
    if (!trimmed) return;

    setSending(true);
    setError(null);
    try {
      const created = await sendConversationMessage(selectedId, trimmed);
      setDraft('');
      setMessages((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created]
      );
      setConversations((prev) =>
        prev.map((c) =>
          c.id === selectedId
            ? {
                ...c,
                lastMessage: {
                  id: created.id,
                  senderId: created.senderId,
                  content: created.content,
                  createdAt: created.createdAt,
                  readAt: created.readAt,
                },
                updatedAt: created.createdAt,
              }
            : c
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : t('chat.sendFailed'));
    } finally {
      setSending(false);
    }
  };

  if (activeConversation) {
    return (
      <div className="h-full flex flex-col bg-[#F8FBFF] dark:bg-[#0B1426] overflow-hidden">
        {/* WhatsApp-style Thread Top Bar */}
        <div className="shrink-0 px-3 py-2.5 bg-white dark:bg-[#12203B] border-b border-[#E5EDF8] dark:border-[#1E355E] flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            aria-label={t('common.back')}
            className="w-10 h-10 rounded-full hover:bg-[#EAF2FF] dark:hover:bg-[#182B4D] text-[#172B4D] dark:text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <UserAvatar
            preference={activeConversation.otherParticipant.avatarPreference}
            size="sm"
          />

          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-[#172B4D] dark:text-white truncate">
              {activeConversation.otherParticipant.fullName}
            </div>
            <div className="text-[11px] text-[#718096] dark:text-slate-400 flex items-center gap-1 truncate">
              <ShieldCheck className="w-3 h-3 text-[#16A36A] shrink-0" />
              <span className="truncate">
                {formatInr(activeConversation.amountInr)} &bull;{' '}
                {activeConversation.exchangeStatus}
              </span>
            </div>
          </div>
        </div>

        {exchanges.length > 1 && (
          <div className="shrink-0 px-3 py-1.5 border-b border-[#E5EDF8] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] flex items-center gap-1.5 overflow-x-auto">
            {exchanges.slice(0, 5).map((ex) => (
              <span
                key={ex.id}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white dark:bg-[#12203B] border border-[#DCEBFF] dark:border-[#1E355E] text-[10px] font-semibold text-[#172B4D] dark:text-slate-200 whitespace-nowrap"
              >
                #{ex.id.slice(0, 6)} &bull; {formatInr(ex.amountInr)} ({ex.status})
              </span>
            ))}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="shrink-0 mx-3 mt-2 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
          >
            {error}
          </div>
        )}

        {/* Scrollable Message Thread */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-2.5">
          {loadingMessages && messages.length === 0 ? (
            <div className="flex items-center justify-center py-12 text-xs text-[#718096] gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
              <span>{t('common.loading')}</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="text-center py-12 text-xs text-[#718096] dark:text-slate-400">
              {t('chat.startConversation')}
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = msg.senderId === user?.id;
              return (
                <div
                  key={msg.id}
                  className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-[13px] shadow-xs ${
                      isMine
                        ? 'bg-[#2563EB] text-white rounded-br-sm'
                        : 'bg-white dark:bg-[#12203B] text-[#172B4D] dark:text-slate-100 border border-[#E5EDF8] dark:border-[#1E355E] rounded-bl-sm'
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words leading-relaxed">
                      {msg.content}
                    </p>
                    <div
                      className={`text-[10px] mt-1 text-right ${
                        isMine ? 'text-[#DBEAFE]' : 'text-[#718096] dark:text-slate-400'
                      }`}
                    >
                      {formatMessageTime(msg.createdAt)}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Fixed Bottom Composer */}
        {canSend ? (
          <form
            onSubmit={handleSend}
            className="shrink-0 px-3 py-2.5 border-t border-[#E5EDF8] dark:border-[#1E355E] bg-white dark:bg-[#12203B] flex items-center gap-2"
          >
            <input
              type="text"
              value={draft}
              maxLength={1000}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={t('chat.inputPlaceholder')}
              disabled={sending}
              aria-label={t('chat.inputPlaceholder')}
              className="flex-1 min-h-[44px] rounded-full border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-4 py-2 text-sm text-[#172B4D] dark:text-white focus:border-[#2563EB] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              aria-label={t('chat.send')}
              className="w-11 h-11 rounded-full bg-[#2563EB] hover:bg-[#173B72] text-white flex items-center justify-center shrink-0 disabled:opacity-50 cursor-pointer transition-colors"
            >
              {sending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
          </form>
        ) : (
          <div className="shrink-0 p-3 border-t border-[#E5EDF8] dark:border-[#1E355E] bg-white dark:bg-[#12203B] text-center text-xs text-[#718096] dark:text-slate-400">
            {t('chat.closedNotice')}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="shrink-0 px-4 pt-3.5 pb-2.5 border-b border-[#E5EDF8] dark:border-[#1E355E] bg-white dark:bg-[#12203B] flex items-center justify-between">
        <div>
          <h1 className="text-base font-bold text-[#172B4D] dark:text-white">
            {t('chat.title')}
          </h1>
          <p className="text-[11px] text-[#718096] dark:text-slate-400">
            {t('chat.conversations')} ({conversations.length})
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="shrink-0 mx-4 mt-3 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#E5EDF8] dark:divide-[#1E355E]">
        {loadingList ? (
          <div className="p-8 flex items-center justify-center gap-2 text-xs text-[#718096]">
            <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
            <span>{t('common.loading')}</span>
          </div>
        ) : conversations.length === 0 ? (
          <div className="p-8 text-center space-y-2 mt-8">
            <div className="w-12 h-12 rounded-2xl bg-[#EAF2FF] dark:bg-[#182B4D] text-[#2563EB] flex items-center justify-center mx-auto">
              <MessageCircle className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-[#172B4D] dark:text-white">
              {t('chat.emptyTitle')}
            </p>
            <p className="text-xs text-[#718096] dark:text-slate-400 max-w-xs mx-auto">
              {t('chat.emptyDesc')}
            </p>
          </div>
        ) : (
          conversations.map((conv) => (
            <button
              key={conv.id}
              type="button"
              onClick={() => setSelectedId(conv.id)}
              className="w-full text-left px-4 py-3.5 flex items-center gap-3 bg-white dark:bg-[#12203B] hover:bg-[#F4F8FF] dark:hover:bg-[#152544] active:bg-[#EAF2FF] transition-colors cursor-pointer"
            >
              <UserAvatar
                preference={conv.otherParticipant.avatarPreference}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#172B4D] dark:text-white truncate">
                    {conv.otherParticipant.fullName}
                  </span>
                  {conv.lastMessage && (
                    <span className="text-[11px] text-[#718096] dark:text-slate-400 shrink-0">
                      {formatMessageTime(conv.lastMessage.createdAt)}
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] mt-0.5">
                  {formatInr(conv.amountInr)} &bull; {conv.exchangeStatus}
                </div>
                <div className="flex items-center justify-between gap-2 mt-0.5">
                  <p className="text-xs text-[#718096] dark:text-slate-400 truncate">
                    {conv.lastMessage?.content || t('chat.noMessagesYet')}
                  </p>
                  {conv.unreadCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#2563EB] text-white text-[10px] font-bold shrink-0">
                      {conv.unreadCount}
                    </span>
                  )}
                </div>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
};
