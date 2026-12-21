import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Loader2,
  MessageCircle,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchConversationMessages,
  fetchConversations,
  openConversationForExchange,
  openConversationForPeer,
  sendConversationMessage,
} from '../services/onpayApi';
import { getSupabaseClient } from '../services/supabaseClient';
import type { ChatConversation, ChatExchangeSummary, ChatMessage } from '../types/onpay';
import { formatInr } from '../utils/geo';
import { UserAvatar } from './UserAvatar';

interface ChatViewProps {
  initialExchangeId?: string | null;
  onClearInitialExchange?: () => void;
  initialPeerUserId?: string | null;
  onClearInitialPeer?: () => void;
  onBackHome: () => void;
}

function formatMessageTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const ChatView: React.FC<ChatViewProps> = ({
  initialExchangeId = null,
  onClearInitialExchange,
  initialPeerUserId = null,
  onClearInitialPeer,
  onBackHome,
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
  const selectedIdRef = useRef<string | null>(null);
  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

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

  // Initial load + optional exchange or peer auto-open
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
      const list = await loadConversations();
      if (active && list.length > 0 && !selectedIdRef.current) {
        // On desktop, auto-select first conversation
        if (typeof window !== 'undefined' && window.innerWidth >= 768) {
          setSelectedId(list[0].id);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [initialExchangeId, initialPeerUserId, loadConversations, onClearInitialExchange, onClearInitialPeer, t]);

  // Load messages when selected conversation changes
  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    loadMessages(selectedId);
  }, [selectedId, loadMessages]);

  // Scroll to newest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  // Supabase Realtime subscription for instant message updates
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

  return (
    <div className="max-w-5xl mx-auto py-3 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[#172B4D] dark:text-white">
            {t('chat.title')}
          </h1>
          <p className="text-xs text-[#718096] dark:text-slate-400">
            {t('chat.subtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] text-xs font-semibold text-[#172B4D] dark:text-slate-200 hover:bg-[#EAF2FF] dark:hover:bg-[#182B4D] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {t('common.backToHome')}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] shadow-xs overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[500px]">
        {/* Conversation List */}
        <aside
          className={`md:col-span-4 border-b md:border-b-0 md:border-r border-[#E5EDF8] dark:border-[#1E355E] flex flex-col ${
            selectedId ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="px-4 py-3 border-b border-[#E5EDF8] dark:border-[#1E355E] text-xs font-bold uppercase tracking-wider text-[#718096] dark:text-slate-400">
            {t('chat.conversations')} ({conversations.length})
          </div>

          {loadingList ? (
            <div className="p-6 flex items-center justify-center gap-2 text-xs text-[#718096]">
              <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
              {t('common.loading')}
            </div>
          ) : conversations.length === 0 ? (
            <div className="p-6 text-center space-y-2 my-auto">
              <MessageCircle className="w-8 h-8 text-[#2563EB] mx-auto opacity-75" />
              <p className="text-xs font-bold text-[#172B4D] dark:text-white">
                {t('chat.emptyTitle')}
              </p>
              <p className="text-[11px] text-[#718096] dark:text-slate-400">
                {t('chat.emptyDesc')}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E5EDF8] dark:divide-[#1E355E] overflow-y-auto flex-1">
              {conversations.map((conv) => {
                const isSelected = conv.id === selectedId;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setSelectedId(conv.id)}
                    className={`w-full text-left px-3.5 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#EAF2FF] dark:bg-[#182B4D]'
                        : 'hover:bg-[#F4F8FF] dark:hover:bg-[#152544]'
                    }`}
                  >
                    <UserAvatar
                      preference={conv.otherParticipant.avatarPreference}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#172B4D] dark:text-white truncate">
                          {conv.otherParticipant.fullName}
                        </span>
                        {conv.lastMessage && (
                          <span className="text-[10px] text-[#718096] dark:text-slate-400 shrink-0">
                            {formatMessageTime(conv.lastMessage.createdAt)}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                        {formatInr(conv.amountInr)} &bull; {conv.exchangeStatus}
                        {(conv.exchangeCount ?? 1) > 1
                          ? ` • ${t('chat.exchangeCount', { count: conv.exchangeCount })}`
                          : ''}
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className="text-[11px] text-[#718096] dark:text-slate-400 truncate">
                          {conv.lastMessage?.content || t('chat.noMessagesYet')}
                        </p>
                        {conv.unreadCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#2563EB] text-white text-[10px] font-bold shrink-0">
                            {conv.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Active Conversation Thread */}
        <section
          className={`md:col-span-8 flex flex-col ${
            selectedId ? 'flex' : 'hidden md:flex'
          }`}
        >
          {!activeConversation ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-xs text-[#718096] dark:text-slate-400">
              <MessageCircle className="w-8 h-8 text-[#2563EB] mb-2 opacity-75" />
              <p className="font-semibold text-[#172B4D] dark:text-white">
                {t('chat.selectConversation')}
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="px-4 py-3 border-b border-[#E5EDF8] dark:border-[#1E355E] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    aria-label={t('common.back')}
                    className="md:hidden p-1.5 rounded-lg hover:bg-[#EAF2FF] dark:hover:bg-[#182B4D] text-[#172B4D] dark:text-white cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <UserAvatar
                    preference={activeConversation.otherParticipant.avatarPreference}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#172B4D] dark:text-white truncate">
                      {activeConversation.otherParticipant.fullName}
                      {activeConversation.otherParticipant.username
                        ? ` (@${activeConversation.otherParticipant.username})`
                        : ''}
                    </div>
                    <div className="text-[11px] text-[#718096] dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                      <ShieldCheck className="w-3 h-3 text-[#16A36A] shrink-0" />
                      <span>
                        {formatInr(activeConversation.amountInr)} &bull;{' '}
                        {activeConversation.exchangeStatus}
                      </span>
                      {exchanges.length > 1 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#EAF2FF] dark:bg-[#182B4D] text-[#2563EB] dark:text-[#60A5FA] text-[10px] font-bold">
                          {t('chat.exchangeCount', { count: exchanges.length })}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {exchanges.length > 1 && (
                <div className="px-4 py-2 border-b border-[#E5EDF8] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] flex items-center gap-1.5 overflow-x-auto">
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

              {/* Message List */}
              <div className="flex-1 p-4 space-y-2.5 overflow-y-auto max-h-[380px] bg-[#F8FBFF] dark:bg-[#0D172B]">
                {loadingMessages && messages.length === 0 ? (
                  <div className="flex items-center justify-center py-8 text-xs text-[#718096] gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
                    {t('common.loading')}
                  </div>
                ) : messages.length === 0 ? (
                  <div className="text-center py-8 text-xs text-[#718096] dark:text-slate-400">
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
                          className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-xs shadow-xs ${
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
                              isMine ? 'text-[#DCEBFF]' : 'text-[#718096] dark:text-slate-400'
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

              {/* Composer */}
              {canSend ? (
                <form
                  onSubmit={handleSend}
                  className="p-3 border-t border-[#E5EDF8] dark:border-[#1E355E] flex items-center gap-2 bg-white dark:bg-[#12203B]"
                >
                  <input
                    type="text"
                    value={draft}
                    maxLength={1000}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    placeholder={t('chat.inputPlaceholder')}
                    disabled={sending}
                    aria-label={t('chat.inputPlaceholder')}
                    className="flex-1 rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-3.5 py-2 text-xs text-[#172B4D] dark:text-white focus:border-[#2563EB] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    aria-label={t('chat.send')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#173B72] text-white text-xs font-bold disabled:opacity-50 cursor-pointer min-h-[38px]"
                  >
                    {sending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span className="hidden sm:inline">{t('chat.send')}</span>
                  </button>
                </form>
              ) : (
                <div className="p-3 border-t border-[#E5EDF8] dark:border-[#1E355E] text-center text-[11px] text-[#718096] dark:text-slate-400">
                  {t('chat.closedNotice')}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
};
