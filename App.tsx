/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef, useTransition } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Wifi, 
  WifiOff, 
  Settings, 
  Power, 
  Zap, 
  Play, 
  Square, 
  Thermometer, 
  Droplets, 
  History, 
  Clock, 
  ShieldAlert, 
  User, 
  LogIn, 
  LogOut,
  Cpu
} from 'lucide-react';

import { DeviceStatus, SensorReading, ToastMessage } from './types';
import SensorChart from './components/SensorChart';
import VoiceController from './components/VoiceController';
import ToastContainer from './components/Toast';
import { getFirebaseConnection, FirebaseConnection } from './firebase';

export default function App() {
  // Firebase configuration states
  const [firebase, setFirebase] = useState<FirebaseConnection | null>(null);
  const [dbStatus, setDbStatus] = useState<'connected' | 'simulating'>('simulating');
  const [user, setUser] = useState<{ email: string | null; displayName: string | null; uid: string | null } | null>(null);

  // Core IoT status state
  const [status, setStatus] = useState<DeviceStatus>({
    relay1: false,
    relay2: false,
    relay3: false,
    relay4: false,
    mode_aktif: 'manual',
    variasi: 0,
    auto_mode: false,
    temp_threshold: 35,
    temperature: 31.4,
    humidity: 74,
  });

  // History lists
  const [readings, setReadings] = useState<SensorReading[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Refs for loops and variations
  const statusRef = useRef<DeviceStatus>(status);
  const variationIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const variationIdxRef = useRef<number>(0);
  const blinkStateRef = useRef<boolean>(false);
  const [, startTransition] = useTransition();

  // Sync ref with current state for interval execution
  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  // Toast Helpers
  const addToast = (message: string, type: 'info' | 'success' | 'warning' | 'error') => {
    const id = Math.random().toString(36).substr(2, 9);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      removeToast(id);
    }, 4500);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Initialize Firebase Connection
  useEffect(() => {
    let isMounted = true;
    getFirebaseConnection().then((connection) => {
      if (!isMounted) return;
      if (connection) {
        setFirebase(connection);
        setDbStatus('connected');
        addToast('Koneksi Firebase berhasil dimuat 🔌', 'success');

        // Track Auth status
        connection.providers.onAuthStateChanged(connection.auth, (fbUser: any) => {
          if (!isMounted) return;
          if (fbUser) {
            setUser({
              email: fbUser.email,
              displayName: fbUser.displayName || 'Operator',
              uid: fbUser.uid,
            });
            addToast(`Selamat datang, ${fbUser.displayName || fbUser.email || 'User'}! 👋`, 'success');
          } else {
            setUser(null);
          }
        });

        // Track Realtime state changes from Firestore
        const deviceDocRef = connection.providers.doc(connection.db, 'iot_dashboard', 'device_alpha');
        const unsubscribe = connection.providers.onSnapshot(deviceDocRef, (docSnap) => {
          if (!isMounted) return;
          if (docSnap.exists()) {
            const data = docSnap.data() as Partial<DeviceStatus>;
            setStatus((prev) => {
              const updated = {
                ...prev,
                relay1: data.relay1 ?? prev.relay1,
                relay2: data.relay2 ?? prev.relay2,
                relay3: data.relay3 ?? prev.relay3,
                relay4: data.relay4 ?? prev.relay4,
                mode_aktif: data.mode_aktif ?? prev.mode_aktif,
                variasi: data.variasi ?? prev.variasi,
                auto_mode: data.auto_mode ?? prev.auto_mode,
                temp_threshold: data.temp_threshold ?? prev.temp_threshold,
                temperature: data.temperature ?? prev.temperature,
                humidity: data.humidity ?? prev.humidity,
              };
              return updated;
            });
          } else {
            // Document doesn't exist, create initial state
            connection.providers.setDoc(deviceDocRef, {
              relay1: false,
              relay2: false,
              relay3: false,
              relay4: false,
              mode_aktif: 'manual',
              variasi: 0,
              auto_mode: false,
              temp_threshold: 35,
              temperature: 31.4,
              humidity: 74,
            }).catch(err => {
              console.error("Error creating device document:", err);
            });
          }
        });

        return () => {
          unsubscribe();
        };
      } else {
        // Run in Simulated Firestore Local Mode
        setDbStatus('simulating');
        addToast('Berjalan dalam Mode Simulasi Lokal IoT 🚀', 'info');
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  // Update current state to Firebase if connected
  const updateDeviceStatus = async (fields: Partial<DeviceStatus>) => {
    // Optimistic Client Update
    setStatus((prev) => {
      const next = { ...prev, ...fields };
      // Check for Toast alerts on manual changes
      if (fields.relay1 !== undefined && fields.relay1 !== prev.relay1) addToast(`Lampu 1: ${fields.relay1 ? 'OFF ➡️ ON 💡' : 'ON ➡️ OFF 🔌'}`, 'info');
      if (fields.relay2 !== undefined && fields.relay2 !== prev.relay2) addToast(`Lampu 2: ${fields.relay2 ? 'OFF ➡️ ON 💡' : 'ON ➡️ OFF 🔌'}`, 'info');
      if (fields.relay3 !== undefined && fields.relay3 !== prev.relay3) addToast(`Lampu 3: ${fields.relay3 ? 'OFF ➡️ ON 💡' : 'ON ➡️ OFF 🔌'}`, 'info');
      if (fields.relay4 !== undefined && fields.relay4 !== prev.relay4) addToast(`Lampu 4: ${fields.relay4 ? 'OFF ➡️ ON 💡' : 'ON ➡️ OFF 🔌'}`, 'info');
      return next;
    });

    if (firebase && dbStatus === 'connected') {
      try {
        const deviceDocRef = firebase.providers.doc(firebase.db, 'iot_dashboard', 'device_alpha');
        await firebase.providers.setDoc(deviceDocRef, fields, { merge: true });
      } catch (err) {
        console.error('Firebase save failure:', err);
        addToast('Sinkronisasi Firebase gagal!', 'error');
      }
    }
  };

  // Google Login / Simulated Login
  const handleLogin = async () => {
    if (firebase && dbStatus === 'connected') {
      try {
        await firebase.providers.signInWithPopup(firebase.auth, firebase.googleProvider);
      } catch (err: any) {
        console.error('Login Error:', err);
        addToast('Gagal Login Firebase!', 'error');
      }
    } else {
      // Simulate authentic operator login
      setUser({
        email: 'riadieef12@gmail.com',
        displayName: 'Riadieef Operator',
        uid: 'user_mock_001_id',
      });
      addToast('Simulasi Login Berhasil! Mode Operator Aktif 👨‍💻', 'success');
    }
  };

  const handleLogout = async () => {
    if (firebase && dbStatus === 'connected') {
      try {
        await firebase.providers.signOut(firebase.auth);
        setUser(null);
        addToast('Logout Berhasil!', 'success');
      } catch (err) {
        console.error('Logout Error:', err);
      }
    } else {
      setUser(null);
      addToast('Logout Mode Simulasi berhasil!', 'success');
    }
  };

  // Loop: Fluctuates Sensor Data and tracks auto modes
  useEffect(() => {
    // Generate initial dummy sensor data
    const now = new Date();
    const mockReadings: SensorReading[] = [];
    for (let i = 19; i >= 0; i--) {
      const pastTime = new Date(now.getTime() - i * 4000);
      const timeStr = pastTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const rTemp = 28 + Math.random() * 5;
      const rHum = 65 + Math.random() * 15;
      mockReadings.push({
        timestamp: `${pastTime.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })} ${timeStr}`,
        temperature: parseFloat(rTemp.toFixed(1)),
        humidity: Math.round(rHum),
      });
    }
    setReadings(mockReadings);

    // Dynamic Sensor Interval Handler (Every 4 seconds)
    const interval = setInterval(() => {
      const current = statusRef.current;
      const tDelta = (Math.random() - 0.5) * 1.2;
      const hDelta = (Math.random() - 0.5) * 2;

      let nextTemp = parseFloat((current.temperature + tDelta).toFixed(1));
      // Anchor temperature within realistic range: 24°C - 38°C
      if (nextTemp < 24) nextTemp = 24.5;
      if (nextTemp > 38) nextTemp = 37.8;

      let nextHum = Math.round(current.humidity + hDelta);
      if (nextHum < 50) nextHum = 52;
      if (nextHum > 95) nextHum = 93;

      const dateObj = new Date();
      const timeStr = dateObj.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const fullTimestamp = `${dateObj.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })} ${timeStr}`;

      const newReading: SensorReading = {
        timestamp: fullTimestamp,
        temperature: nextTemp,
        humidity: nextHum,
      };

      // Update history arrays
      startTransition(() => {
        setReadings((prev) => {
          const next = [...prev, newReading];
          if (next.length > 20) next.shift();
          return next;
        });
      });

      // State triggering logic
      let updatedFields: Partial<DeviceStatus> = {
        temperature: nextTemp,
        humidity: nextHum,
      };

      // Exceeded Danger alert triggers once
      if (nextTemp > 35 && current.temperature <= 35) {
        addToast(`Peringatan! Suhu melebihi 35°C (Terdeteksi ${nextTemp}°C) 🌡️`, 'warning');
      }

      // 6. MODE OTOMATIS BERDASARKAN SUHU
      if (current.auto_mode) {
        if (nextTemp > current.temp_threshold) {
          // If Temp > Threshold, all relay ON
          if (!current.relay1 || !current.relay2 || !current.relay3 || !current.relay4) {
            updatedFields = {
              ...updatedFields,
              relay1: true,
              relay2: true,
              relay3: true,
              relay4: true,
            };
            addToast('Suhu melebihi ambang batas! Semua relay ON otomatis ⚡', 'warning');
          }
        } else {
          // If Temp <= Threshold, all relay OFF
          if (current.relay1 || current.relay2 || current.relay3 || current.relay4) {
            updatedFields = {
              ...updatedFields,
              relay1: false,
              relay2: false,
              relay3: false,
              relay4: false,
            };
            addToast('Suhu normal kembali! Semua relay OFF otomatis ❄️', 'info');
          }
        }
      }

      updateDeviceStatus(updatedFields);
    }, 4000);

    return () => clearInterval(interval);
  }, []);

  // Handler for Light variation loop cycles
  useEffect(() => {
    // Clear any active loops first
    if (variationIntervalRef.current) {
      clearInterval(variationIntervalRef.current);
      variationIntervalRef.current = null;
    }

    const mode = status.mode_aktif;
    const vType = status.variasi;

    if (mode === 'variasi') {
      if (vType === 1) {
        // running light cycle
        addToast('Memulai Variasi Running Light 🏃‍♂️', 'success');
        variationIdxRef.current = 0;
        variationIntervalRef.current = setInterval(() => {
          const idx = variationIdxRef.current;
          setStatus((prev) => ({
            ...prev,
            relay1: idx === 0,
            relay2: idx === 1,
            relay3: idx === 2,
            relay4: idx === 3,
          }));
          variationIdxRef.current = (idx + 1) % 4;
        }, 500);
      } else if (vType === 2) {
        // blinking all cycle
        addToast('Memulai Variasi Blinking All 🚨', 'success');
        blinkStateRef.current = false;
        variationIntervalRef.current = setInterval(() => {
          const active = !blinkStateRef.current;
          blinkStateRef.current = active;
          setStatus((prev) => ({
            ...prev,
            relay1: active,
            relay2: active,
            relay3: active,
            relay4: active,
          }));
        }, 700);
      }
    } else {
      // Manual mode defaults back
    }

    return () => {
      if (variationIntervalRef.current) {
        clearInterval(variationIntervalRef.current);
      }
    };
  }, [status.mode_aktif, status.variasi]);

  // Voice Command integration
  const handleVoiceCommand = (command: string, value: any) => {
    if (command === 'relay1') updateDeviceStatus({ relay1: value });
    else if (command === 'relay2') updateDeviceStatus({ relay2: value });
    else if (command === 'relay3') updateDeviceStatus({ relay3: value });
    else if (command === 'relay4') updateDeviceStatus({ relay4: value });
    else if (command === 'all') {
      updateDeviceStatus({
        relay1: value,
        relay2: value,
        relay3: value,
        relay4: value,
      });
    } else if (command === 'variasi') {
      updateDeviceStatus({
        mode_aktif: 'variasi',
        variasi: value,
      });
    } else if (command === 'manual') {
      updateDeviceStatus({
        mode_aktif: 'manual',
        variasi: 0,
      });
    }
  };

  // Quick utility switches
  const triggerAllRelays = (isOn: boolean) => {
    updateDeviceStatus({
      relay1: isOn,
      relay2: isOn,
      relay3: isOn,
      relay4: isOn,
    });
    addToast(isOn ? 'Seluruh Relay dinyalakan! ⚡' : 'Seluruh Relay dimatikan! 🔌', 'success');
  };

  return (
    <div className="min-h-screen bg-[#0A0B10] text-[#E0E2E6] font-sans tracking-tight pb-12 antialiased selection:bg-cyan-500/30">
      {/* Decorative Radial glow spots */}
      <div className="absolute top-0 left-1/4 w-[400px] h-[400px] bg-cyan-500/5 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute top-1/3 right-1/4 w-[450px] h-[450px] bg-purple-500/5 rounded-full blur-[120px] pointer-events-none" />

      {/* Main Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        
        {/* TOP STATUS BAR & PROFILE */}
        <header className="flex flex-col sm:flex-row items-center justify-between gap-4 hardware-panel p-4 rounded-xl mb-8">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-cyan-500 rounded flex items-center justify-center shadow-[0_0_20px_rgba(34,211,238,0.3)]">
              <Cpu className="w-6 h-6 text-slate-900 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold uppercase tracking-tight text-white block">Smart Home Control Hub</h1>
                <span className="text-[8px] bg-cyan-500/15 text-cyan-400 border border-cyan-500/20 px-1.5 py-0.5 rounded font-mono font-bold">
                  v4.2.0-STABLE
                </span>
              </div>
              <p className="text-[10px] text-slate-550 font-mono">SYSTEM VERSION 4.2.0 | STATION ID: ESP32-WROOM-01</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 justify-center">
            {/* Database Sync Status Indicators */}
            <div className={`flex items-center gap-2 px-3.5 py-1.5 bg-slate-900/60 rounded-full border text-[11px] font-mono uppercase tracking-widest ${
              dbStatus === 'connected' 
                ? 'border-emerald-500/30 text-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.15)]' 
                : 'border-rose-500/30 text-rose-450 shadow-[0_0_12px_rgba(239,68,68,0.1)]'
            }`}>
              <span className={`w-2 h-2 rounded-full ${dbStatus === 'connected' ? 'bg-emerald-400 animate-pulse' : 'bg-rose-500 animate-pulse'}`} />
              Firebase {dbStatus === 'connected' ? 'Online' : 'Offline'}
            </div>

            {/* Profile Action Card */}
            {user ? (
              <div className="flex items-center gap-2.5 bg-zinc-900/80 border border-zinc-800 p-1.5 pl-3 rounded-xl">
                <div className="flex flex-col text-right">
                  <span className="text-xs font-semibold text-zinc-200 truncate max-w-[120px]">
                    {user.displayName}
                  </span>
                  <span className="text-[9px] text-zinc-500 font-mono italic">
                    {user.email}
                  </span>
                </div>
                <button
                  onClick={handleLogout}
                  className="p-2 rounded-lg bg-zinc-800/80 hover:bg-rose-500/10 hover:text-rose-400 text-zinc-400 transition-colors cursor-pointer"
                  title="Logout"
                  id="btn-logout"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={handleLogin}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700/80 hover:bg-zinc-850 text-zinc-200 text-xs font-semibold transition-all shadow-sm cursor-pointer"
                id="btn-login"
              >
                <LogIn className="w-4 h-4" />
                Login Google / Operator
              </button>
            )}
          </div>
        </header>

        {/* 6. MODE OTOMATIS AMBANG BATAS WARNER */}
        {status.auto_mode && status.temperature > status.temp_threshold && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mb-6 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 flex items-center justify-between shadow-[0_0_15px_rgba(245,158,11,0.05)]"
            id="bar-temp-crisis"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400">
                <ShieldAlert className="w-5 h-5 animate-bounce" />
              </div>
              <div>
                <p className="text-sm font-bold text-zinc-100">Mode Auto Aktif - Suhu melebihi batas!</p>
                <p className="text-xs text-zinc-400 mt-0.5">Suhu sensor ({status.temperature}°C) terpantau di atas limit batas amannya ({status.temp_threshold}°C). Seluruh relay dikunci ON.</p>
              </div>
            </div>
            <span className="text-[10px] font-mono bg-amber-500/20 text-amber-400 px-2.5 py-1 rounded-full font-bold uppercase tracking-wider">
              CRITICAL STATE
            </span>
          </motion.div>
        )}

        {/* BENTO GRID LAYOUT */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* LEFT SIDE: MONITORING & GAUGES (5 Cols) */}
          <section className="lg:col-span-5 flex flex-col gap-6">
            
            {/* 1. MONITORING SENSOR */}
            <div className="hardware-panel p-5 rounded-2xl flex flex-col gap-4">
              <h2 className="text-xs font-bold text-slate-500 uppercase tracking-widest flex justify-between select-none">
                <span>Environmental</span>
                <span className="text-cyan-500">LIVE</span>
              </h2>
              
              <div className="grid grid-cols-2 gap-4">
                {/* Temperature Card */}
                <div className="lcd-display p-4 rounded-lg border-l-4 border-l-orange-500">
                  <p className="text-[10px] text-orange-500 uppercase font-mono mb-1">Temperature</p>
                  <div className="flex items-baseline justify-between">
                    <span className="text-3xl font-bold tracking-tighter text-orange-100 font-mono">
                      {status.temperature.toFixed(1)}
                    </span>
                    <span className="text-sm font-mono text-orange-500">°C</span>
                  </div>
                </div>

                {/* Humidity Card */}
                <div className="lcd-display p-4 rounded-lg border-l-4 border-l-cyan-500">
                  <p className="text-[10px] text-cyan-500 uppercase font-mono mb-1">Humidity</p>
                  <div className="flex items-baseline justify-between">
                    <span className="text-3xl font-bold tracking-tighter text-cyan-100 font-mono">
                      {status.humidity.toFixed(0)}
                    </span>
                    <span className="text-sm font-mono text-cyan-500">%</span>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800/50 flex flex-col gap-2">
                <div className="flex justify-between items-center text-[11px]">
                  <span className="uppercase tracking-wider text-slate-400 font-mono">Auto-Mode Limit</span>
                  <span className="text-xs font-mono bg-slate-800 px-2.5 py-0.5 rounded text-orange-400 font-bold">
                    {status.temp_threshold.toFixed(1)}°C
                  </span>
                </div>
                <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-orange-500 transition-all duration-500" 
                    style={{ width: `${Math.min(100, Math.max(5, (status.temperature / 45) * 100))}%` }}
                  />
                </div>
              </div>
            </div>

            {/* 3. RELAY CONTROL BOARD */}
            <div className="hardware-panel p-5 rounded-2xl flex flex-col gap-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Relay Array Control</h3>
                  <p className="text-[10px] text-slate-400 font-mono">ESP32 MULTI-CHANNEL SWITCH GATEWAY</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => triggerAllRelays(true)}
                    className="px-3 py-1.5 bg-cyan-500/10 border border-cyan-500/30 rounded-lg text-cyan-400 text-[10px] font-bold uppercase tracking-widest hover:bg-cyan-500/20 transition-all btn-press cursor-pointer"
                    disabled={status.mode_aktif === 'variasi'}
                    id="btn-all-on"
                  >
                    Master All ON
                  </button>
                  <button
                    onClick={() => triggerAllRelays(false)}
                    className="px-3 py-1.5 bg-slate-900 border border-slate-700/60 rounded-lg text-slate-400 text-[10px] font-bold uppercase tracking-widest hover:bg-slate-800 transition-all btn-press cursor-pointer"
                    disabled={status.mode_aktif === 'variasi'}
                    id="btn-all-off"
                  >
                    Master All OFF
                  </button>
                </div>
              </div>

              {/* Relay Switched Grid */}
              <div className="grid grid-cols-2 gap-3">
                {[
                  { key: 'relay1', label: 'LAMP 1', desc: 'Selasar Depan' },
                  { key: 'relay2', label: 'LAMP 2', desc: 'Kamar Tengah' },
                  { key: 'relay3', label: 'LAMP 3', desc: 'Dapur Belakang' },
                  { key: 'relay4', label: 'LAMP 4', desc: 'Taman Luar' }
                ].map((relay) => {
                  const state = status[relay.key as keyof DeviceStatus] as boolean;
                  const isLocked = status.mode_aktif === 'variasi';
                  
                  return (
                    <button
                      key={relay.key}
                      onClick={() => !isLocked && updateDeviceStatus({ [relay.key]: !state })}
                      className={`h-20 rounded-xl flex flex-col items-center justify-center space-y-1 transition-all btn-press border-2 ${
                        isLocked 
                          ? 'bg-zinc-950/20 border-slate-900/45 cursor-not-allowed opacity-40' 
                          : 'cursor-pointer hover:border-slate-550'
                      } ${
                        state 
                          ? 'active-glow-cyan bg-cyan-950/20' 
                          : 'hardware-panel border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                      disabled={isLocked}
                      id={`btn-relay-${relay.key}`}
                    >
                      <span className="text-[10px] font-mono tracking-wider opacity-60 uppercase">{relay.label}</span>
                      <span className="text-xs font-bold uppercase tracking-wide">
                        {state ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {status.mode_aktif === 'variasi' && (
                <p className="text-[10px] text-center text-zinc-500 italic mt-1 bg-zinc-950/20 py-2 border border-dashed border-zinc-800/60 rounded-lg font-mono">
                  💡 Relay dikunci oleh Mode Variasi yang sedang aktif.
                </p>
              )}
            </div>

            {/* 4. LIGHT VARIATIONS CONTROLS (VARIASI LAMPU) */}
            <div className="hardware-panel p-5 rounded-2xl flex flex-col justify-between">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Variation Modes</h3>
                  <p className="text-[10px] text-slate-400 font-mono">AUTOMATED LIGHT SEQUENCE CHANNELS</p>
                </div>

                <div className="flex items-center gap-2 px-3 py-1 bg-slate-900 rounded-lg border border-slate-800/50 font-mono uppercase text-[10px]">
                  <span className="text-slate-400">Mode:</span>
                  <span className="font-bold text-cyan-400">{status.mode_aktif}</span>
                </div>
              </div>

              {/* Mode switch bar */}
              <div className="grid grid-cols-2 gap-2 bg-slate-900/60 p-1.5 rounded-xl border border-slate-800/40 mb-4 text-[11px] font-mono">
                <button
                  onClick={() => updateDeviceStatus({ mode_aktif: 'manual', variasi: 0 })}
                  className={`py-1 rounded-lg text-center font-bold tracking-tight transition-all cursor-pointer btn-press uppercase ${
                    status.mode_aktif === 'manual'
                      ? 'bg-slate-800 text-cyan-400 border border-slate-700/60 shadow-sm'
                      : 'text-slate-500 hover:text-slate-350'
                  }`}
                  id="switch-mode-manual"
                >
                  Manual Control
                </button>
                <button
                  onClick={() => updateDeviceStatus({ mode_aktif: 'variasi', variasi: 1 })}
                  className={`py-1 rounded-lg text-center font-bold tracking-tight transition-all cursor-pointer btn-press uppercase ${
                    status.mode_aktif === 'variasi'
                      ? 'bg-slate-800 text-cyan-400 border border-slate-700/60 shadow-sm'
                      : 'text-slate-500 hover:text-slate-350'
                  }`}
                  id="switch-mode-variasi"
                >
                  Variasi Loops
                </button>
              </div>

              {/* Mode Specific Buttons */}
              {status.mode_aktif === 'variasi' ? (
                <div className="grid grid-cols-1 gap-2" id="variasi-active-section">
                  <button
                    onClick={() => updateDeviceStatus({ variasi: 1 })}
                    className={`p-3 rounded-lg text-xs font-mono text-left transition-all btn-press flex justify-between items-center cursor-pointer ${
                      status.variasi === 1
                        ? 'bg-purple-950/25 border-2 border-purple-500 text-purple-300 shadow-[0_0_12px_rgba(168,85,247,0.3)]'
                        : 'bg-slate-800/40 border border-slate-700 hover:border-purple-500/50 text-slate-300'
                    }`}
                    id="btn-variasi-1"
                  >
                    <span>01. Running Light</span>
                    <span className={`w-2 h-2 rounded-full ${status.variasi === 1 ? 'bg-purple-500 shadow-[0_0_8px_#a855f7] animate-pulse' : 'bg-slate-700'}`} />
                  </button>

                  <button
                    onClick={() => updateDeviceStatus({ variasi: 2 })}
                    className={`p-3 rounded-lg text-xs font-mono text-left transition-all btn-press flex justify-between items-center cursor-pointer ${
                      status.variasi === 2
                        ? 'bg-purple-950/25 border-2 border-purple-500 text-purple-300 shadow-[0_0_12px_rgba(168,85,247,0.3)]'
                        : 'bg-slate-800/40 border border-slate-700 hover:border-purple-500/50 text-slate-300'
                    }`}
                    id="btn-variasi-2"
                  >
                    <span>02. Blinking All</span>
                    <span className={`w-2 h-2 rounded-full ${status.variasi === 2 ? 'bg-purple-500 shadow-[0_0_8px_#a855f7] animate-pulse' : 'bg-slate-700'}`} />
                  </button>

                  <button
                    onClick={() => updateDeviceStatus({ mode_aktif: 'manual', variasi: 0 })}
                    className="py-2.5 bg-red-950/20 border border-red-900/50 hover:border-red-500/50 text-red-400 text-center text-[10px] font-bold uppercase tracking-widest mt-4 btn-press rounded-lg cursor-pointer"
                    id="btn-variasi-stop"
                  >
                    Stop Variasi
                  </button>
                </div>
              ) : (
                <div className="border border-slate-800/50 border-dashed rounded-xl p-4 text-center bg-zinc-950/25 font-mono text-[10px] text-zinc-500">
                  ⚠️ SELECT <span className="text-cyan-400 font-bold">VARIASI LOOPS</span> ABOVE TO RUN THE AUTOMATED LIGHT PROGRAM PATH.
                </div>
              )}

              {/* Climate state limits */}
              <div className="mt-4 pt-4 border-t border-slate-800/60 flex items-center space-x-2">
                <span className={`w-2 h-2 rounded-full ${status.auto_mode && status.temperature > status.temp_threshold ? 'bg-orange-500 shadow-[0_0_8px_#f97316] animate-pulse' : 'bg-slate-700'}`} />
                <span className="text-[9px] font-mono uppercase text-slate-500">
                  {status.auto_mode && status.temperature > status.temp_threshold ? 'Auto-Override Active: Temp > 35°C' : 'Auto-Override Standard Monitor'}
                </span>
              </div>
            </div>

          </section>

          {/* RIGHT SIDE: CHARTS, SPEECH, AUTO MODE (7 Cols) */}
          <section className="lg:col-span-7 flex flex-col gap-6">

            {/* 6. MODE OTOMATIS KONFIGURASI */}
            <div className="hardware-panel p-5 rounded-2xl animate-fade-in" id="auto-mode-card">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all ${
                    status.auto_mode
                      ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30 shadow-[0_0_12px_rgba(245,158,11,0.15)]'
                      : 'bg-slate-900 border border-slate-800 text-slate-550'
                  }`}>
                    <Thermometer className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Temperature Guard</h3>
                    <p className="text-[10px] text-slate-400 font-mono">AUTOMATED SAFETY OVERRIDE TRIGGERS</p>
                  </div>
                </div>

                <div className="flex items-center gap-5">
                  {/* Threshold Input */}
                  <div className="flex items-center gap-1.5 font-mono text-xs">
                    <span className="text-slate-500">LIMIT:</span>
                    <input
                      type="number"
                      value={status.temp_threshold}
                      onChange={(e) => updateDeviceStatus({ temp_threshold: parseFloat(e.target.value) || 35 })}
                      className="w-14 bg-slate-900 border border-slate-800 focus:border-cyan-500/50 text-center py-1 rounded text-xs font-bold outline-none text-orange-400"
                      min="-20"
                      max="100"
                      step="1"
                      id="input-temp-threshold"
                    />
                    <span className="text-slate-500">°C</span>
                  </div>

                  {/* Toggle Switch */}
                  <button
                    onClick={() => updateDeviceStatus({ auto_mode: !status.auto_mode })}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out outline-none ${
                      status.auto_mode ? 'bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.2)]' : 'bg-zinc-800'
                    }`}
                    id="toggle-auto-mode"
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-zinc-950 shadow ring-0 transition duration-200 ease-in-out ${
                        status.auto_mode ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* 2. GRAFIK SENSOR REALTIME */}
            <div className="hardware-panel p-5 rounded-2xl">
              <SensorChart data={readings} />
            </div>

            {/* 5. VOICE COMMAND (WEB SPEECH API) */}
            <VoiceController onCommand={handleVoiceCommand} addToast={addToast} />

            {/* 8. RIWAYAT DATA SENSOR */}
            <div className="hardware-panel p-5 rounded-2xl" id="history-sensor-table">
              <div className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
                  <History className="w-4.5 h-4.5 text-indigo-400" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest">System Logs / History</h3>
                  <p className="text-[10px] text-slate-400 font-mono">Daftar rekaman parameter dan telemetri sensor otomatis</p>
                </div>
              </div>

              {/* Table rendering last 10 */}
              <div className="overflow-x-auto border border-slate-800/60 rounded-xl bg-slate-900/10">
                <table className="w-full text-left text-[11px] font-mono text-slate-400">
                  <thead className="bg-[#0F172A] border-b border-slate-800 text-slate-500 text-[10px] uppercase font-bold tracking-wider">
                    <tr>
                      <th className="px-4 py-2.5 font-bold">TIMESTAMP</th>
                      <th className="px-4 py-2.5 font-bold text-orange-400/85">TEMPERATURE</th>
                      <th className="px-4 py-2.5 font-bold text-cyan-400/85">HUMIDITY</th>
                      <th className="px-4 py-2.5 font-bold">STATUS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/40">
                    {readings.slice(-10).reverse().map((r, i) => {
                      const isHot = r.temperature > status.temp_threshold;
                      return (
                        <tr key={i} className="hover:bg-white/5 transition-colors">
                          <td className="px-4 py-2 whitespace-nowrap text-slate-300">
                            {r.timestamp.split(' ').pop()}
                          </td>
                          <td className="px-4 py-2 font-bold text-orange-400 whitespace-nowrap">
                            {r.temperature.toFixed(1)}°C
                          </td>
                          <td className="px-4 py-2 font-bold text-cyan-400 whitespace-nowrap">
                            {r.humidity}%
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap">
                            {isHot ? (
                              <span className="text-rose-400 font-bold uppercase text-[10px] tracking-wide animate-pulse">
                                WARNING
                              </span>
                            ) : (
                              <span className="text-emerald-500 font-bold uppercase text-[10px] tracking-wide">
                                NORMAL
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

          </section>

        </div>

      </div>

      {/* TOAST SYSTEM RENDERING */}
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </div>
  );
}
