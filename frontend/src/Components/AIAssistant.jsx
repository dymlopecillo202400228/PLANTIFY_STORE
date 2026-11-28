import { useState, useRef, useEffect } from "react";
import {
  Bot,
  Sprout,
  X,
  Send,
  Sparkles,
  MessageCircle
} from "lucide-react";
import api from "../ApiClient/api";
import "../Style/AIAssistant.css";

export default function AIAssistant({ initialOpen = false }) {
  const [isOpen, setIsOpen] = useState(initialOpen);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "Hello! Welcome to Plantify. I'm your AI gardening assistant. How can I help you today?"
    }
  ]);

  const bottomRef = useRef(null);
  const requestPending = useRef(false);

  const suggestions = [
    "Best plants for beginners",
    "Plants under PHP 500",
    "Indoor plant recommendations",
    "How to care for succulents?"
  ];

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      bottomRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest"
      });
    }
  }, [messages, loading, isOpen]);

  async function sendMessage(question) {
    const text = question.trim();

    if (
      !text ||
      text.length > 500 ||
      requestPending.current ||
      !navigator.onLine
    ) {
      return;
    }

    requestPending.current = true;

    setMessages((previous) => [
      ...previous,
      {
        role: "user",
        text
      }
    ]);

    setInput("");
    setLoading(true);

    try {
      const response = await api.post("/ai/chat", {
        message: text
      });

      const reply =
        response.data?.data?.reply ||
        response.data?.reply;

      if (typeof reply !== "string" || !reply.trim()) {
        throw new Error("Invalid AI response.");
      }

      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text: reply
        }
      ]);
    } catch (error) {
      const errorMessage =
        error.response?.status === 503
          ? "AI is currently unavailable. Please use the Shop search instead."
          : error.response?.data?.error?.message ||
            error.response?.data?.message ||
            "Sorry, I couldn't answer your question right now. Please try again.";

      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text: errorMessage
        }
      ]);
    } finally {
      requestPending.current = false;
      setLoading(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    sendMessage(input);
  }

  return (
    <div className="plantify-ai">
      {isOpen && (
        <section
          className="plantify-ai-window"
          aria-label="Plantify AI Assistant"
        >
          <header className="plantify-ai-header">
            <div className="plantify-ai-avatar">
              <Sprout size={25} />
            </div>

            <div className="plantify-ai-heading">
              <h3>Plantify AI Assistant</h3>
              <p>Your gardening companion</p>
            </div>

            <button
              type="button"
              className="plantify-ai-close"
              onClick={() => setIsOpen(false)}
              aria-label="Close AI assistant"
            >
              <X size={21} />
            </button>
          </header>

          <div
            className="plantify-ai-messages"
            role="log"
            aria-live="polite"
          >
            <div className="plantify-ai-date">
              <Sparkles size={13} />
              AI-Assisted Gardening
            </div>

            {!isOnline && (
              <div className="plantify-ai-message assistant">
                <div className="plantify-ai-bot">
                  <Bot size={18} />
                </div>

                <div className="plantify-ai-bubble">
                  You are currently offline. Connect to the
                  internet to use the AI assistant.
                </div>
              </div>
            )}

            {messages.map((message, index) => (
              <div
                key={index}
                className={`plantify-ai-message ${message.role}`}
              >
                {message.role === "assistant" && (
                  <div className="plantify-ai-bot">
                    <Bot size={18} />
                  </div>
                )}

                <div className="plantify-ai-bubble">
                  {message.text}
                </div>
              </div>
            ))}

            {loading && (
              <div className="plantify-ai-message assistant">
                <div className="plantify-ai-bot">
                  <Bot size={18} />
                </div>

                <div
                  className="plantify-ai-typing"
                  aria-label="AI is responding"
                >
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
              </div>
            )}

            {messages.length === 1 && (
              <div className="plantify-ai-suggestions">
                <p>Try asking me:</p>

                {suggestions.map((question) => (
                  <button
                    type="button"
                    key={question}
                    onClick={() => sendMessage(question)}
                    disabled={loading || !isOnline}
                  >
                    {question}
                  </button>
                ))}
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          <form
            className="plantify-ai-form"
            onSubmit={handleSubmit}
          >
            <input
              type="text"
              value={input}
              onChange={(event) =>
                setInput(event.target.value)
              }
              placeholder={
                isOnline
                  ? "Ask about plants..."
                  : "You are offline"
              }
              aria-label="Your gardening question"
              maxLength={500}
              disabled={!isOnline}
            />

            <button
              type="submit"
              disabled={
                loading ||
                !input.trim() ||
                !isOnline
              }
              aria-label="Send message"
            >
              <Send size={19} />
            </button>
          </form>

          <div className="plantify-ai-footer">
            <Sparkles size={12} />
            {"Powered by AI \u00B7 Plantify"}
          </div>
        </section>
      )}

      <button
        type="button"
        className="plantify-ai-launcher"
        onClick={() => setIsOpen((previous) => !previous)}
        aria-label={
          isOpen
            ? "Close gardening assistant"
            : "Open gardening assistant"
        }
        aria-expanded={isOpen}
      >
        {isOpen ? (
          <X size={27} />
        ) : (
          <MessageCircle size={27} />
        )}

        {!isOpen && (
          <span className="plantify-ai-indicator">
            <Sparkles size={11} />
          </span>
        )}
      </button>
    </div>
  );
}