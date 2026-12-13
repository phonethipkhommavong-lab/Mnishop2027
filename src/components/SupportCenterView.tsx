import React, { useEffect, useRef, useState } from 'react';
import { Headphones, MessageCircle, Send, Store } from 'lucide-react';
import { AppLanguage, StoreChatMessage } from '../types/shop';
import { TRANSLATIONS } from '../i18n/translations';
import { BackReturnButton } from './BackReturnButton';
import { ContactChannelsPanel } from './ContactChannelsPanel';
import {
  formatChatTimeLabel,
  readStoreChatMessages,
  saveStoreChatMessages,
  STORE_CHAT_UPDATED_EVENT,
} from '../utils/storeChatStorage';

interface SupportCenterViewProps {
  language: AppLanguage;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  onBack: () => void;
  onCopyContact: (label: string, value: string) => void;
  onStoreChatReply?: (replyText: Record<AppLanguage, string>) => void;
  supportEmail?: string;
}

export const SupportCenterView: React.FC<SupportCenterViewProps> = ({
  language,
  customerId,
  customerName,
  customerPhone,
  onBack,
  onCopyContact,
  onStoreChatReply,
  supportEmail,
}) => {
  const t = TRANSLATIONS[language];
  const [messages, setMessages] = useState<StoreChatMessage[]>(readStoreChatMessages);
  const [inputText, setInputText] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const syncMessages = () => setMessages(readStoreChatMessages());
    window.addEventListener(STORE_CHAT_UPDATED_EVENT, syncMessages);
    window.addEventListener('storage', syncMessages);
    return () => {
      window.removeEventListener(STORE_CHAT_UPDATED_EVENT, syncMessages);
      window.removeEventListener('storage', syncMessages);
    };
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const visibleMessages = messages.filter((msg) => {
    if (!customerId) return true;
    if (!msg.customerId) return true;
    return msg.customerId === customerId;
  });

  const chatCopy = {
    th: {
      chatTitle: 'แชตกับทางร้าน Mini Shop',
      chatSubtitle: 'สอบถามสินค้า ออเดอร์ หรือการจัดส่งได้โดยตรง',
      placeholder: 'พิมพ์ข้อความถึงทางร้าน...',
      send: 'ส่ง',
      empty: 'เริ่มต้นแชตกับเจ้าหน้าที่ร้านค้าได้เลย',
      storeName: 'Mini Shop Admin',
    },
    lo: {
      chatTitle: 'ແຊັດກັບທາງຮ້ານ Mini Shop',
      chatSubtitle: 'ສອບຖາມສິນຄ້າ ອໍເດີ້ ຫຼື ການຈັດສົ່ງໄດ້ໂດຍກົງ',
      placeholder: 'ພິມຂໍ້ຄວາມຫາທາງຮ້ານ...',
      send: 'ສົ່ງ',
      empty: 'ເລີ່ມຕົ້ນແຊັດກັບເຈົ້າໜ້າທີ່ຮ້ານຄ້າໄດ້ເລີຍ',
      storeName: 'Mini Shop Admin',
    },
    en: {
      chatTitle: 'Chat with Mini Shop',
      chatSubtitle: 'Ask directly about products, orders, or delivery',
      placeholder: 'Type a message to the store...',
      send: 'Send',
      empty: 'Start chatting with our store support team',
      storeName: 'Mini Shop Admin',
    },
    zh: {
      chatTitle: '联系 Mini Shop 客服聊天',
      chatSubtitle: '直接咨询商品、订单或配送问题',
      placeholder: '输入发给商家的消息...',
      send: '发送',
      empty: '开始与店铺客服对话',
      storeName: 'Mini Shop Admin',
    },
  }[language];

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed) return;

    const customerMsg: StoreChatMessage = {
      id: `chat-${Date.now()}-c`,
      sender: 'customer',
      text: trimmed,
      timeLabel: formatChatTimeLabel(),
      timestamp: Date.now(),
      customerId,
      customerName,
      customerPhone,
      storeName: chatCopy.storeName,
    };

    const nextAfterCustomer = [...readStoreChatMessages(), customerMsg];
    saveStoreChatMessages(nextAfterCustomer);
    setMessages(nextAfterCustomer);
    setInputText('');

    // Store auto-acknowledgement reply + push real notification with iPhone sound
    window.setTimeout(() => {
      const replyByLang: Record<AppLanguage, string> = {
        th: `ได้รับข้อความ "${trimmed}" แล้วครับ เจ้าหน้าที่กำลังตรวจสอบและจะตอบกลับโดยเร็ว`,
        lo: `ໄດ້ຮັບຂໍ້ຄວາມ "${trimmed}" ແລ້ວ ເຈົ້າໜ້າທີ່ກຳລັງກວດສອບ ແລະ ຈະຕອບກັບໂດຍໄວ`,
        en: `We received "${trimmed}". Our store team is checking and will reply shortly.`,
        zh: `已收到您的消息“${trimmed}”，客服正在核实并将尽快回复您。`,
      };
      const storeMsg: StoreChatMessage = {
        id: `chat-${Date.now()}-s`,
        sender: 'store',
        text: replyByLang[language],
        timeLabel: formatChatTimeLabel(),
        timestamp: Date.now(),
        customerId,
        customerName,
        customerPhone,
        storeName: chatCopy.storeName,
      };
      const nextAfterReply = [...readStoreChatMessages(), storeMsg];
      saveStoreChatMessages(nextAfterReply);
      setMessages(nextAfterReply);
      onStoreChatReply?.(replyByLang);
    }, 900);
  };

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600 shrink-0">
            <Headphones className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-sky-700">{t.supportKicker}</p>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-sky-950 tracking-tight">
              {t.supportTitle}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              {t.supportDesc}
            </p>
          </div>
        </div>

        <BackReturnButton onClick={onBack} label={t.backBtn} />
      </div>

      {/* Live Store Chat Box */}
      <div className="bg-white rounded-2xl border border-sky-200 shadow-xs overflow-hidden">
        <div className="px-4 py-3 bg-gradient-to-r from-[#EFF7FF] to-white border-b border-sky-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <MessageCircle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 truncate">
                {chatCopy.chatTitle}
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                {chatCopy.chatSubtitle}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>Online</span>
          </span>
        </div>

        <div className="p-4 h-64 overflow-y-auto bg-[#F8FCFF] space-y-2.5">
          {visibleMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 space-y-2">
              <Store className="w-7 h-7 text-sky-300" />
              <p className="text-xs">{chatCopy.empty}</p>
            </div>
          ) : (
            visibleMessages.map((msg) => {
              const isCustomer = msg.sender === 'customer';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    isCustomer ? 'items-end' : 'items-start'
                  }`}
                >
                  <span className="text-[10px] text-slate-400 mb-0.5 px-1">
                    {isCustomer ? customerName || 'You' : msg.storeName || chatCopy.storeName} ·{' '}
                    {msg.timeLabel}
                  </span>
                  <div
                    className={`max-w-[82%] px-3.5 py-2 rounded-2xl text-xs sm:text-sm leading-relaxed break-words ${
                      isCustomer
                        ? 'bg-sky-600 text-white rounded-br-sm'
                        : 'bg-white text-slate-800 border border-sky-100 rounded-bl-sm shadow-2xs'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              );
            })
          )}
          <div ref={chatEndRef} />
        </div>

        <form
          onSubmit={handleSendMessage}
          className="p-3 bg-white border-t border-sky-100 flex items-center gap-2"
        >
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={chatCopy.placeholder}
            className="flex-1 min-w-0 px-3.5 py-2 text-xs sm:text-sm border border-sky-200 rounded-xl focus:outline-none focus:border-sky-500"
          />
          <button
            type="submit"
            disabled={!inputText.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 rounded-xl transition-colors shrink-0"
          >
            <Send className="w-3.5 h-3.5 shrink-0" />
            <span>{chatCopy.send}</span>
          </button>
        </form>
      </div>

      <ContactChannelsPanel
        onCopyText={onCopyContact}
        supportEmail={supportEmail}
        language={language}
      />
    </section>
  );
};
