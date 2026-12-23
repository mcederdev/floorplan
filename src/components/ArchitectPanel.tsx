import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Loader2, PanelRightClose, RotateCcw } from 'lucide-react';
import type { ArchitectMessage } from '../types/architecture';

interface ArchitectPanelProps {
  messages: ArchitectMessage[];
  suggestedPrompts: string[];
  loading: boolean;
  error: string | null;
  onSend: (text: string) => void;
  onStop: () => void;
  onCollapse: () => void;
  onClearError: () => void;
  onResetChat: () => void;
}

/** Shows **fet text** from the architect as bold instead of literal asterisks */
function renderBold(content: string): React.ReactNode[] {
  return content
    .split(/\*\*(.+?)\*\*/g)
    .map((part, i) => (i % 2 === 1 ? <strong key={i}>{part}</strong> : part));
}

export function ArchitectPanel({
  messages,
  suggestedPrompts,
  loading,
  error,
  onSend,
  onStop,
  onCollapse,
  onClearError,
  onResetChat,
}: ArchitectPanelProps) {
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  function handleSubmit() {
    const text = input.trim();
    if (!text || loading) return;
    setInput('');
    onSend(text);
  }

  return (
    <div className="flex flex-col h-full bg-white">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#DADDE2]">
        <div>
          <h2 className="font-display text-sm font-semibold text-[#17191D]">
            Din arkitekt
          </h2>
          <p className="text-[11px] text-[#555B66]">
            Beskriv ändringar eller ett helt nytt hus
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={onResetChat}
            title="Ny dialog"
            className="p-1.5 text-[#555B66] hover:text-[#17191D] hover:bg-[#F4F5F7] rounded-md cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onCollapse}
            title="Dölj panel"
            className="p-1.5 text-[#555B66] hover:text-[#17191D] hover:bg-[#F4F5F7] rounded-md cursor-pointer transition-colors"
          >
            <PanelRightClose className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={msg.role === 'user' ? 'flex justify-end' : 'flex flex-col'}
          >
            {msg.role === 'user' ? (
              <div className="max-w-[88%] px-3.5 py-2.5 bg-[#274C77] text-white text-[13px] leading-relaxed rounded-lg rounded-br-sm">
                {msg.content}
              </div>
            ) : (
              <div className="text-[13px] leading-relaxed text-[#1E2126]">
                <div className="flex items-center gap-2 text-[11px] text-[#7A818C] mb-1">
                  <span className="font-medium text-[#17191D]">Arkitekt</span>
                  {msg.didUpdatePlan && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#274C77] font-medium">
                        Ritningen uppdaterad
                      </span>
                    </>
                  )}
                </div>
                <p className="whitespace-pre-wrap">{renderBold(msg.content)}</p>
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-[#555B66] py-1">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#274C77]" />
            <span>Arkitekten skissar. Det kan ta någon minut…</span>
            <button onClick={onStop} className="ml-auto font-medium underline cursor-pointer">
              Avbryt
            </button>
          </div>
        )}

        {error && (
          <div className="p-3 bg-[#FEF2F2] border border-[#F5C6C6] rounded-md text-xs text-[#8E2424]">
            <p>{error}</p>
            <button
              onClick={onClearError}
              className="mt-1.5 font-medium underline cursor-pointer"
            >
              Stäng
            </button>
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Quick suggestions */}
      {suggestedPrompts.length > 0 && !loading && (
        <div className="px-4 pb-2 flex flex-wrap gap-1.5">
          {suggestedPrompts.slice(0, 3).map((prompt) => (
            <button
              key={prompt}
              onClick={() => onSend(prompt)}
              className="text-left text-[11px] px-2.5 py-1.5 bg-[#F4F5F7] hover:bg-[#E7E9ED] text-[#17191D] border border-[#E0E3E8] rounded-md transition-colors cursor-pointer"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      {/* Composer */}
      {/* Not a <form>: sandboxed viewers block form submission */}
      <div
        className="p-3 border-t border-[#DADDE2] bg-[#FAFBFD]"
      >
        <div className="flex items-end gap-2 bg-white border border-[#CFD4DC] rounded-lg px-3 py-2 focus-within:border-[#274C77] transition-colors">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            rows={2}
            placeholder="T.ex. Rita ett enplanshus på 135 m² med bastu och stor altan i söder…"
            className="flex-1 resize-none text-base sm:text-[13px] text-[#17191D] placeholder:text-[#868E9B] focus:outline-none bg-transparent leading-snug"
          />
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!input.trim() || loading}
            aria-label="Skicka önskemål"
            className="p-2 bg-[#274C77] hover:bg-[#1E3B5C] disabled:bg-[#CFD4DC] text-white rounded-md shrink-0 cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
