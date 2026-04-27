/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Phone, 
  PhoneOff, 
  Mic, 
  MicOff, 
  Send, 
  AlertTriangle, 
  User, 
  Volume2, 
  RefreshCw,
  CheckCircle,
  MessageSquare,
  ShieldAlert,
  GraduationCap
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { getElsaResponse, generateElsaAudio } from './services/geminiService';

const App = () => {
  const [status, setStatus] = useState<'idle' | 'connected' | 'ended'>('idle');
  const [frustration, setFrustration] = useState(70);
  const [messages, setMessages] = useState<{ role: 'user' | 'model', text: string }[]>([]);
  const [userInput, setUserInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  
  const scrollRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

  useEffect(() => {
    // Initialize Web Speech API
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = false;
      recognitionRef.current.lang = 'en-US';

      recognitionRef.current.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setUserInput(transcript);
        setIsListening(false);
        handleSend(transcript);
      };

      recognitionRef.current.onerror = (event: any) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
        if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setError(`Microphone error: ${event.error}`);
        }
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }
  }, []);

  const toggleListening = () => {
    if (!recognitionRef.current) {
      setError("Speech recognition is not supported in this browser.");
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
    } else {
      setUserInput('');
      setError(null);
      try {
        recognitionRef.current.start();
        setIsListening(true);
      } catch (err) {
        console.error('Speech recognition start error:', err);
        setError("Could not start microphone.");
      }
    }
  };

  const pcmToWav = (base64: string, sampleRate: number) => {
    const binary = atob(base64);
    
    // Check for existing RIFF header (WAV)
    if (binary.startsWith('RIFF') && binary.slice(8, 12) === 'WAVE') {
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new Blob([bytes], { type: 'audio/wav' });
    }

    const length = binary.length;
    const buffer = new ArrayBuffer(44 + length);
    const view = new DataView(buffer);

    /* RIFF identifier */
    view.setUint32(0, 0x52494646, false);
    /* file length */
    view.setUint32(4, 36 + length, true);
    /* RIFF type */
    view.setUint32(8, 0x57415645, false);
    /* format chunk identifier */
    view.setUint32(12, 0x666d7420, false);
    /* format chunk length */
    view.setUint32(16, 16, true);
    /* sample format (raw) */
    view.setUint16(20, 1, true);
    /* channel count */
    view.setUint16(22, 1, true);
    /* sample rate */
    view.setUint32(24, sampleRate, true);
    /* byte rate (sample rate * block align) */
    view.setUint32(28, sampleRate * 2, true);
    /* block align (channel count * bytes per sample) */
    view.setUint16(32, 2, true);
    /* bits per sample */
    view.setUint16(34, 16, true);
    /* data chunk identifier */
    view.setUint32(36, 0x64617461, false);
    /* data chunk length */
    view.setUint32(40, length, true);

    for (let i = 0; i < length; i++) {
      view.setUint8(44 + i, binary.charCodeAt(i));
    }

    return new Blob([buffer], { type: 'audio/wav' });
  };

  const playElsaAudio = async (text: string, currentFrustration: number) => {
    setIsSpeaking(true);
    try {
      const emotion = currentFrustration > 70 ? "extremely angry and shouting" : 
                      currentFrustration > 40 ? "annoyed and impatient" : "grudgingly calm";
      
      const base64Audio = await generateElsaAudio(text, emotion);
      const audioBlob = pcmToWav(base64Audio, 24000);
      const audioUrl = URL.createObjectURL(audioBlob);
      
      if (audioRef.current) {
        audioRef.current.src = audioUrl;
        audioRef.current.onended = () => {
          setIsSpeaking(false);
          URL.revokeObjectURL(audioUrl);
        };
        
        // Use a promise to handle play() and catch errors (like autoplay blocks)
        try {
          await audioRef.current.play();
        } catch (playError) {
          console.warn("Autoplay prevented or playback failed:", playError);
          // If play fails, we still want to reset the state
          setIsSpeaking(false);
        }
      }
    } catch (err) {
      console.error("Audio generation or playback error:", err);
      setIsSpeaking(false);
    }
  };

  const handleStartCall = async () => {
    setStatus('connected');
    const introText = "I have been waiting for twenty minutes! This is ridiculous! I want my money back NOW for that pathetic service I got yesterday!";
    
    setMessages([{ role: 'model', text: introText }]);
    playElsaAudio(introText, 80);
  };

  const handleSend = async (overrideText?: string) => {
    const text = typeof overrideText === 'string' ? overrideText : userInput;
    if (!text.trim() || isTyping) return;
    
    const newMessages = [...messages, { role: 'user' as const, text }];
    setMessages(newMessages);
    setUserInput('');
    setIsTyping(true);
    setError(null);

    try {
      const data = await getElsaResponse(text, frustration, messages);
      
      const newFrustration = Math.min(Math.max(frustration + data.frustrationDelta, 0), 100);
      setFrustration(newFrustration);

      if (data.success) {
        setMessages(prev => [...prev, { role: 'model', text: data.text }]);
        setSummary(data.success);
        await playElsaAudio(data.text, newFrustration);
        setStatus('ended');
      } else {
        setMessages(prev => [...prev, { role: 'model', text: data.text }]);
        await playElsaAudio(data.text, newFrustration);
      }
    } catch (err) {
      setError("Communication line unstable. Please try again.");
      console.error(err);
    } finally {
      setIsTyping(false);
    }
  };

  const getAngerColor = (level: number) => {
    if (level > 70) return 'text-red-500 border-red-500 bg-red-500/10';
    if (level > 30) return 'text-orange-400 border-orange-400 bg-orange-400/10';
    return 'text-emerald-400 border-emerald-400 bg-emerald-400/10';
  };

  const getAngerStatus = (level: number) => {
    if (level > 80) return "EXPLOSIVE: Shouting and abrasive.";
    if (level > 50) return "HOSTILE: Guarded and impatient.";
    if (level > 20) return "ANNOYED: Willing to hear basic facts.";
    return "STABILIZED: Listening to solutions.";
  };

  return (
    <div className="flex flex-col h-screen bg-[#020617] text-slate-100 font-sans selection:bg-blue-500/30 overflow-hidden relative">
      <div className="mesh-bg" />
      <audio ref={audioRef} className="hidden" />
      
      {/* Top Navigation */}
      <header className="h-20 flex items-center px-8 justify-between shrink-0 z-20">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 glass-card flex items-center justify-center">
            <Phone className="text-blue-400" size={24} />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">ELSA Simulation Platform</h1>
            <p className="text-[10px] text-slate-400 font-mono uppercase tracking-widest leading-none mt-1">Difficult Personalities Training // Module V.1</p>
          </div>
        </div>
        
        <div className="flex items-center gap-6">
          <div className="text-right hidden sm:block">
            <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Session Status</p>
            <p className="text-lg font-mono text-blue-400">{status === 'connected' ? 'LIVE SYNC' : 'INACTIVE'}</p>
          </div>
          {status === 'connected' && (
            <motion.button 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              onClick={() => setStatus('ended')}
              className="h-12 px-6 bg-red-500/10 border border-red-500/20 text-red-500 rounded-full font-bold text-sm hover:bg-red-500/20 transition-all flex items-center gap-2 group"
            >
              <PhoneOff size={16} className="group-hover:rotate-12 transition-transform" /> 
              <span>TERMINATE CALL</span>
            </motion.button>
          )}
        </div>
      </header>

      <main className="flex-1 grid grid-cols-12 gap-6 p-8 overflow-hidden z-10">
        {/* Left Column: Subject Profile */}
        <div className="col-span-12 lg:col-span-4 flex flex-col gap-6 overflow-hidden">
          <div className="glass-card flex-1 p-8 flex flex-col items-center">
            <div className="relative mb-8">
              <motion.div 
                animate={{ scale: isSpeaking ? [1, 1.05, 1] : 1 }}
                transition={{ repeat: Infinity, duration: 1.5 }}
                className={`w-40 h-40 rounded-full flex items-center justify-center border-4 transition-all duration-700 overflow-hidden ${frustration > 70 ? 'border-red-500/50 status-glow-red' : frustration > 30 ? 'border-orange-400/50' : 'border-emerald-400/50'}`}
              >
                <div className="w-full h-full bg-slate-800 flex items-center justify-center relative">
                  <div className={`absolute inset-0 bg-gradient-to-t from-transparent transition-colors duration-700 ${frustration > 70 ? 'from-red-900/40' : frustration > 30 ? 'from-orange-900/20' : 'from-emerald-900/20'}`} />
                  <User size={80} className="text-slate-300 relative z-10" />
                </div>
              </motion.div>
              
              <AnimatePresence>
                {isSpeaking && (
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute -bottom-2 right-0 bg-red-600 text-[10px] font-bold px-2 py-1 rounded-md pulse-red shadow-lg"
                  >
                    VOICE ACTIVE
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="text-center mb-8">
              <h2 className="text-2xl font-bold text-white tracking-tight">Elsa V.</h2>
              <p className={`text-sm font-medium transition-colors duration-700 ${frustration > 70 ? 'text-red-400' : frustration > 30 ? 'text-orange-400' : 'text-emerald-400'}`}>
                Persona: Entitled/Aggressive
              </p>
            </div>

            <div className="w-full space-y-8">
              <div className="space-y-3">
                <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest">
                  <span className="text-slate-400">Frustration Index</span>
                  <span className={frustration > 70 ? 'text-red-500' : frustration > 30 ? 'text-orange-400' : 'text-emerald-400'}>{frustration}%</span>
                </div>
                <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                  <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: `${frustration}%` }}
                    className={`h-full transition-colors duration-700 ${frustration > 70 ? 'bg-red-500' : frustration > 30 ? 'bg-orange-500' : 'bg-emerald-500'}`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-white/5 rounded-2xl p-4 border border-white/5 backdrop-blur-sm">
                  <p className="text-[10px] text-slate-500 uppercase font-bold tracking-widest mb-1">Emotion</p>
                  <p className="text-sm font-mono truncate">{frustration > 70 ? 'Volatile' : frustration > 30 ? 'Hostile' : 'Yielding'}</p>
                </div>
                <div className="bg-white/5 rounded-2xl p-4 border border-white/5 backdrop-blur-sm">
                  <p className="text-[10px] text-slate-500 uppercase font-bold tracking-widest mb-1">Status</p>
                  <p className="text-sm font-mono truncate">{status === 'idle' ? 'Ready' : 'In Call'}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="glass-card p-6 border-blue-500/20 bg-blue-500/[0.02]">
            <div className="flex items-center gap-2 mb-3">
              <ShieldAlert size={16} className="text-blue-400" />
              <h3 className="text-xs font-bold uppercase tracking-widest text-blue-400">Live Coaching AI</h3>
            </div>
            <p className="text-xs leading-relaxed text-slate-300 italic">
              "{frustration > 70 ? "She feels dismissed. Lower the professional distance and use emotional mirroring." : 
                frustration > 40 ? "She is testing your patience. Maintain firm yet empathetic boundaries." : 
                "Positive movement. Introduce the resolution steps now while she is listening."}"
            </p>
          </div>
        </div>

        {/* Right Column: Interaction Hub */}
        <div className="col-span-12 lg:col-span-8 glass-card overflow-hidden flex flex-col relative">
          
          <AnimatePresence>
            {status === 'idle' && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 z-40 bg-slate-950/80 backdrop-blur-xl flex flex-col items-center justify-center p-12 text-center"
              >
                <motion.div 
                  animate={{ y: [0, -10, 0] }}
                  transition={{ repeat: Infinity, duration: 3 }}
                  className="w-20 h-20 bg-blue-600 rounded-3xl flex items-center justify-center mb-6 shadow-2xl shadow-blue-500/30"
                >
                  <Phone size={32} className="text-white" />
                </motion.div>
                <h2 className="text-3xl font-bold mb-4 tracking-tight">Incoming Transaction Dispute</h2>
                <p className="text-slate-400 mb-8 max-w-sm text-sm">
                  User is escalating over a refund request. System indicates high probability of verbal aggression.
                </p>
                <button 
                  onClick={handleStartCall}
                  className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-4 px-12 rounded-2xl transition-all shadow-xl shadow-blue-600/30 active:scale-95"
                >
                  ESTABLISH COMMS
                </button>
              </motion.div>
            )}

            {status === 'ended' && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="absolute inset-0 z-40 bg-[#020617]/95 backdrop-blur-2xl flex flex-col items-center justify-center p-12 text-center"
              >
                <div className="w-16 h-16 bg-emerald-500/10 border border-emerald-500/30 rounded-full flex items-center justify-center mb-6">
                  <CheckCircle size={28} className="text-emerald-500" />
                </div>
                <h2 className="text-3xl font-bold mb-4">Simulation Result</h2>
                <div className="glass-card bg-white/[0.02] p-8 rounded-3xl mb-8 max-w-xl">
                  <p className="text-[10px] text-emerald-500 font-bold uppercase tracking-widest mb-3">Post-Action Report</p>
                  <p className="text-slate-200 text-lg leading-relaxed italic">"{summary || "Scenario terminated according to protocol."}"</p>
                </div>
                <button 
                  onClick={() => window.location.reload()}
                  className="flex items-center gap-2 bg-white/5 hover:bg-white/10 text-white font-semibold py-3 px-8 rounded-2xl border border-white/10 transition-all active:scale-95"
                >
                  <RefreshCw size={18} /> RESTART PROTOCOL
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Interaction Log */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-8 space-y-8">
            {messages.map((msg, i) => (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                key={i} 
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div className={`max-w-[80%] ${msg.role === 'user' ? 'text-right' : 'text-left'}`}>
                  <div className={`glass-card p-5 rounded-3xl text-sm leading-relaxed ${
                    msg.role === 'user' 
                      ? 'bg-blue-600/10 border-r-4 border-r-blue-500 rounded-tr-none' 
                      : 'bg-slate-800/40 border-l-4 border-l-red-500 rounded-tl-none'
                  }`}>
                    {msg.text}
                  </div>
                  <p className={`text-[10px] mt-2 font-mono uppercase tracking-widest ${msg.role === 'user' ? 'text-blue-400/60' : 'text-slate-500'}`}>
                    {(new Date()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {msg.role === 'user' ? 'TRAINEE RESPONSE' : 'VOICE-TO-TEXT ANALYSIS'}
                  </p>
                </div>
              </motion.div>
            ))}
            
            {isTyping && (
              <div className="flex justify-start">
                <div className="bg-white/5 p-4 rounded-full flex gap-1.5 items-center backdrop-blur-sm border border-white/5">
                  <motion.div animate={{ scale: [1, 1.3, 1] }} transition={{ repeat: Infinity, duration: 0.8 }} className="w-1 h-1 bg-slate-500 rounded-full" />
                  <motion.div animate={{ scale: [1, 1.3, 1] }} transition={{ repeat: Infinity, duration: 0.8, delay: 0.2 }} className="w-1 h-1 bg-slate-500 rounded-full" />
                  <motion.div animate={{ scale: [1, 1.3, 1] }} transition={{ repeat: Infinity, duration: 0.8, delay: 0.4 }} className="w-1 h-1 bg-slate-500 rounded-full" />
                </div>
              </div>
            )}
          </div>

          {/* User Input Terminal */}
          <div className="p-8 border-t border-white/10 bg-black/20 backdrop-blur-md">
            {error && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-[10px] font-bold flex items-center gap-2"
              >
                <AlertTriangle size={14} />
                {error}
                <button onClick={() => setError(null)} className="ml-auto underline">Dismiss</button>
              </motion.div>
            )}
            <div className="flex gap-4 items-center">
              <div className={`flex-1 glass-card h-14 px-6 flex items-center gap-4 transition-all ${userInput.trim() ? 'bg-white/10 border-blue-500/30' : 'bg-white/5'} ${isListening ? 'ring-2 ring-red-500/50 border-red-500/30' : ''}`}>
                <button 
                  onClick={toggleListening}
                  disabled={status !== 'connected' || isTyping}
                  className={`transition-colors ${isListening ? 'text-red-500' : 'text-slate-500 hover:text-blue-400'}`}
                >
                  {isListening ? <MicOff size={18} /> : <Mic size={18} />}
                </button>
                <input 
                  type="text" 
                  disabled={status !== 'connected' || isTyping}
                  value={userInput}
                  onChange={(e) => setUserInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                  placeholder={isListening ? "Listening..." : "Type your response or system command..."}
                  className="bg-transparent border-none focus:ring-0 text-sm flex-1 placeholder:text-slate-600 disabled:cursor-not-allowed"
                />
              </div>
              <motion.button 
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={handleSend}
                disabled={!userInput.trim() || isTyping || status !== 'connected'}
                className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-all ${userInput.trim() && !isTyping ? 'bg-blue-600 shadow-lg shadow-blue-600/30' : 'bg-slate-800 text-slate-600 cursor-not-allowed opacity-50'}`}
              >
                <Send size={20} className="text-white" />
              </motion.button>
            </div>
            
            <div className="mt-4 flex justify-center gap-12">
              <div className={`flex items-center gap-2 transition-opacity ${status === 'connected' ? 'opacity-100' : 'opacity-30'}`}>
                <div className={`w-2 h-2 rounded-full ${isListening ? 'bg-red-500 animate-ping' : (status === 'connected' ? 'bg-green-500 animate-pulse' : 'bg-slate-500')}`} />
                <span className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">{isListening ? 'Recording Audio' : 'Microphone Ready'}</span>
              </div>
              <div className="flex items-center gap-2 opacity-30">
                <div className="w-2 h-2 rounded-full bg-slate-500" />
                <span className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Secure Uplink</span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default App;
