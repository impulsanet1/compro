/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { Receipt, ReceiptItem, ReceiptStatus, getItemOrderIds, formatProviderStatus, getNormalizedStatus } from "../types";
import { callBackendApi, createTimeoutSignal } from "../services/providerApi";
import { handleFirestoreError, OperationType } from "../utils/firestoreErrorHandler";
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  RefreshCw,
  ShieldCheck,
  Package,
  Calendar,
  TrendingUp,
  MessageCircle,
  Search,
  Instagram,
  Youtube,
  ExternalLink,
  Zap
} from "lucide-react";

interface PublicTrackingViewProps {
  initialTrackingId?: string | null;
}

interface ItemTrackingMetrics {
  orderId: string;
  found: boolean;
  status: string;
  rawStatus?: string;
  mappedStatus: "en_proceso" | "procesando" | "parcial" | "completado" | "cancelado" | "garantia_en_proceso" | "desconocido";
  startCount: number | null;
  remains: number | null;
  delivered: number | null;
  progressPercent: number | null;
  estimatedDelivery: string | null;
  liveInstagram?: {
    username: string;
    currentFollowers: number | null;
    startFollowers: number | null;
    delivered: number | null;
    verified: boolean;
    source: string;
    error?: string;
  } | null;
}

const UNKNOWN_TRACKING_MESSAGE =
  "Estamos consultando el estado de tu pedido. Vuelve a intentar en unos minutos.";

function buildUnknownMetrics(
  orderId: string,
  startCount: number | null = null,
  customMessage?: string
): ItemTrackingMetrics {
  return {
    orderId,
    found: false,
    status: "Consultando",
    mappedStatus: "desconocido",
    startCount,
    remains: null,
    delivered: null,
    progressPercent: null,
    estimatedDelivery: customMessage || UNKNOWN_TRACKING_MESSAGE,
  };
}

type SupportedNetwork = "instagram" | "facebook" | "tiktok" | "youtube" | "generic";

function detectItemNetwork(
  item: ReceiptItem,
  receiptAccount?: string
): SupportedNetwork {
  const snId = (item.socialNetworkId || "").toLowerCase();
  const snName = (item.socialNetworkName || "").toLowerCase();
  const srvName = (item.serviceName || "").toLowerCase();
  const target = (item.targetAccount || receiptAccount || "").toLowerCase();

  // 1. Facebook checks
  if (
    target.includes("facebook.com") ||
    target.includes("fb.com") ||
    target.includes("fb.watch") ||
    snId.includes("facebook") ||
    snName.includes("facebook") ||
    srvName.includes("facebook")
  ) {
    return "facebook";
  }

  // 2. TikTok checks
  if (
    target.includes("tiktok.com") ||
    snId.includes("tiktok") ||
    snName.includes("tiktok") ||
    srvName.includes("tiktok")
  ) {
    return "tiktok";
  }

  // 3. YouTube checks
  if (
    target.includes("youtube.com") ||
    target.includes("youtu.be") ||
    snId.includes("youtube") ||
    snName.includes("youtube") ||
    srvName.includes("youtube")
  ) {
    return "youtube";
  }

  // 4. Instagram checks
  if (
    target.includes("instagram.com") ||
    snId.includes("instagram") ||
    snName.includes("instagram") ||
    srvName.includes("instagram") ||
    srvName.includes("insta")
  ) {
    return "instagram";
  }

  if (snId === "instagram") return "instagram";
  if (snId === "facebook") return "facebook";
  if (snId === "tiktok") return "tiktok";
  if (snId === "youtube") return "youtube";

  return "generic";
}

function resolveItemUrl(
  network: SupportedNetwork,
  targetAccount?: string
): string | null {
  if (!targetAccount) return null;
  const trimmed = targetAccount.trim();
  if (!trimmed) return null;

  // Direct valid URLs (do not modify if already a valid URL)
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (/^www\./i.test(trimmed)) {
    return `https://${trimmed}`;
  }

  const clean = trimmed.replace(/^@+/, "").split(/[/?#\s]/)[0];
  if (!clean) return null;

  switch (network) {
    case "facebook":
      return `https://facebook.com/${clean}`;
    case "tiktok":
      return `https://tiktok.com/@${clean}`;
    case "instagram":
      return `https://instagram.com/${clean}`;
    case "youtube":
      return `https://youtube.com/@${clean}`;
    default:
      return null;
  }
}

function formatAccountDisplay(targetAccount?: string): string {
  if (!targetAccount) return "";
  const trimmed = targetAccount.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const u = new URL(trimmed);
      const cleanPath = u.pathname.length > 22 ? u.pathname.slice(0, 22) + "..." : u.pathname;
      return `${u.hostname}${cleanPath}`;
    } catch {
      return trimmed.length > 30 ? trimmed.slice(0, 30) + "..." : trimmed;
    }
  }
  return trimmed.startsWith("@") ? trimmed : `@${trimmed}`;
}

export const PublicTrackingView: React.FC<PublicTrackingViewProps> = ({
  initialTrackingId
}) => {
  const [trackingId, setTrackingId] = useState<string>(initialTrackingId || "");
  const [searchInput, setSearchInput] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(Boolean(initialTrackingId));
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [liveMetrics, setLiveMetrics] = useState<Record<string, ItemTrackingMetrics>>({});
  const [liveConfigured, setLiveConfigured] = useState<boolean | null>(null);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const [businessName, setBusinessName] = useState<string>("ImpulsaNet");
  const [supportWhatsapp, setSupportWhatsapp] = useState<string>("573208354198");

  // Load business contact info for WhatsApp support
  useEffect(() => {
    async function loadBusinessInfo() {
      try {
        const snap = await getDoc(doc(db, "config", "business"));
        if (snap.exists()) {
          const data = snap.data();
          if (data.businessName) setBusinessName(data.businessName);
          if (data.whatsapp) setSupportWhatsapp(data.whatsapp);
        }
      } catch (err: any) {
        if (err?.code === "permission-denied" || (err?.message && err.message.includes("permissions"))) {
          handleFirestoreError(err, OperationType.GET, "config/business");
        }
        // Fallback to defaults
      }
    }
    loadBusinessInfo();
  }, []);

  // Function to load receipt safely (by Firestore ID or Folio consecutive e.g. IMP-1186 or 1186)
  const fetchReceipt = async (id: string) => {
    const cleanInput = (id || "").trim();
    if (!cleanInput) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const docRef = doc(db, "receipts", cleanInput);
      const snapshot = await getDoc(docRef);

      if (snapshot.exists()) {
        const data = { id: snapshot.id, ...snapshot.data() } as Receipt;
        setReceipt(data);
        await fetchLiveMetrics(data);
        return;
      }

      setError("No se encontró ningún comprobante con este identificador. Por favor verifica el enlace o código QR de tu factura.");
      setReceipt(null);
    } catch (err: any) {
      if (err?.code === "permission-denied" || (err?.message && err.message.includes("permissions"))) {
        handleFirestoreError(err, OperationType.GET, `receipts/${cleanInput}`);
      }
      console.error("Error loading tracking receipt:", err);
      setError("No se pudo cargar la información del pedido. Por favor intenta nuevamente.");
      setReceipt(null);
    } finally {
      setLoading(false);
      setLastUpdated(new Date());
    }
  };

  // Function to query MazSocialMarket provider status through safe server proxy
  const fetchLiveMetrics = async (receiptData: Receipt) => {
    const services = receiptData.services || [];
    const rawOrderIds: string[] = [];

    services.forEach((item) => {
      const ids = getItemOrderIds(item);
      ids.forEach((id) => {
        const clean = (id || "").replace(/^#/, "").trim();
        if (/^\d{1,15}$/.test(clean)) {
          rawOrderIds.push(clean);
        }
      });
    });

    const orderIds = Array.from(new Set(rawOrderIds)).slice(0, 10);
    if (orderIds.length === 0) {
      setLiveMetrics({});
      setLiveConfigured(null);
      return;
    }

    const timeout = createTimeoutSignal(15000);
    try {
      const data = await callBackendApi<{
        success?: boolean;
        liveConfigured?: boolean;
        tracking?: ItemTrackingMetrics[];
        error?: string;
      }>("tracking/customer-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderIds,
          items: services.map((item) => ({
            orderId: item.orderId?.trim(),
            orderIds: getItemOrderIds(item),
            quantity: item.quantity,
            startCount: item.startCount,
          })),
        }),
        signal: timeout.signal,
      });

      if (typeof data?.liveConfigured === "boolean") {
        setLiveConfigured(data.liveConfigured);
      }

      if (data?.success && Array.isArray(data.tracking)) {
        const metricsMap: Record<string, ItemTrackingMetrics> = {};
        data.tracking.forEach((t: ItemTrackingMetrics) => {
          metricsMap[String(t.orderId)] = t;
        });
        orderIds.forEach((id) => {
          if (!metricsMap[id]) {
            metricsMap[id] = buildUnknownMetrics(id);
          }
        });
        setLiveMetrics(metricsMap);
      } else {
        const fallbackMap: Record<string, ItemTrackingMetrics> = {};
        orderIds.forEach((id) => {
          fallbackMap[id] = buildUnknownMetrics(id, null, data?.error);
        });
        setLiveMetrics(fallbackMap);
      }
    } catch (err) {
      console.warn("Customer tracking status error:", err);
      const fallbackMap: Record<string, ItemTrackingMetrics> = {};
      orderIds.forEach((id) => {
        fallbackMap[id] = buildUnknownMetrics(id);
      });
      setLiveMetrics(fallbackMap);
    } finally {
      timeout.cleanup();
    }
  };

  useEffect(() => {
    if (trackingId) {
      fetchReceipt(trackingId);
    } else {
      setLoading(false);
    }
  }, [trackingId]);

  const handleManualSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim()) return;
    setTrackingId(searchInput.trim());
    fetchReceipt(searchInput.trim());
  };

  const handleRefresh = async () => {
    if (!receipt) return;
    setRefreshing(true);
    await fetchLiveMetrics(receipt);
    setLastUpdated(new Date());
    setRefreshing(false);
  };

  // Helper for overall status badge (normalized across legacy & current statuses)
  const getStatusBadge = (status?: string) => {
    const rawLower = (status || "").toLowerCase().trim();
    if (rawLower === "desconocido") {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-300">
          <Clock className="w-4 h-4 text-amber-600" />
          Consultando
        </span>
      );
    }
    const s = getNormalizedStatus(status);
    if (s === "completado") {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-300">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          Completado
        </span>
      );
    }
    if (s === "cancelado") {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-800 border border-rose-300">
          <AlertCircle className="w-4 h-4 text-rose-600" />
          Cancelado / En Garantía
        </span>
      );
    }
    if (s === "garantia_en_proceso") {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-300">
          <Clock className="w-4 h-4 text-amber-600" />
          Garantía en Proceso
        </span>
      );
    }
    if (s === "parcial") {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-orange-50 text-orange-800 border border-orange-300">
          <Clock className="w-4 h-4 text-orange-600" />
          Parcial
        </span>
      );
    }
    if (s === "procesando") {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-sky-50 text-sky-800 border border-sky-300">
          <Clock className="w-4 h-4 text-sky-600 animate-spin" />
          Procesando
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-800 border border-blue-300">
        <Clock className="w-4 h-4 text-blue-600 animate-spin" />
        En Curso
      </span>
    );
  };

  const baseReceiptStatus: ReceiptStatus = receipt ? getNormalizedStatus(receipt.status) : "en_proceso";

  const effectiveHeroStatus: ReceiptStatus = (() => {
    if (!receipt) return "en_proceso";
    const allNumericIds = Array.from(
      new Set(
        (receipt.services || [])
          .flatMap((it) => getItemOrderIds(it))
          .map((oid) => (oid || "").replace(/^#/, "").trim())
          .filter((oid) => /^\d{1,15}$/.test(oid))
      )
    );
    const matchedLive = allNumericIds
      .map((oid) => liveMetrics[oid])
      .filter((m): m is ItemTrackingMetrics => Boolean(m && m.found));

    if (allNumericIds.length > 0 && matchedLive.length === allNumericIds.length) {
      if (matchedLive.every((m) => m.mappedStatus === "completado")) return "completado";
      if (baseReceiptStatus === "garantia_en_proceso") return "garantia_en_proceso";
      if (matchedLive.some((m) => m.mappedStatus === "parcial")) return "parcial";
      if (matchedLive.some((m) => m.mappedStatus === "procesando")) return "procesando";
      if (matchedLive.some((m) => m.mappedStatus === "en_proceso")) return "en_proceso";
      if (matchedLive.some((m) => m.mappedStatus === "cancelado")) return "cancelado";
    }
    return baseReceiptStatus;
  })();

  const folioNumber = receipt ? `IMP-${String(receipt.consecutive || 1).padStart(4, "0")}` : "";

  const getSupportWhatsappUrl = () => {
    let cleanWa = (supportWhatsapp || "573208354198").replace(/\D/g, "");
    if (cleanWa.length === 10 && !cleanWa.startsWith("57")) {
      cleanWa = "57" + cleanWa;
    }
    return `https://wa.me/${cleanWa}?text=${encodeURIComponent(
      `Hola ${businessName}, quisiera consultar el estado de mi pedido con comprobante ${folioNumber}.`
    )}`;
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100/80 text-gray-900 pb-12 font-sans antialiased">
      {/* Top Navigation Bar */}
      <header className="bg-white border-b border-gray-200/80 sticky top-0 z-30 shadow-2xs backdrop-blur-md">
        <div className="max-w-3xl mx-auto px-4 h-15 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-black text-sm shadow-xs">
              IN
            </div>
            <div>
              <span className="font-extrabold text-base tracking-tight text-gray-900 block leading-tight">
                Impulsa<span className="text-indigo-600">Net</span>
              </span>
              <span className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider block">
                Seguimiento de Comprobante
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {receipt && (
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 border border-gray-200 transition cursor-pointer active:scale-95"
                title="Actualizar métricas en vivo"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-indigo-600 ${refreshing ? "animate-spin" : ""}`} />
                <span className="hidden sm:inline">Actualizar</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-3xl mx-auto px-4 pt-6 sm:pt-8">
        {loading ? (
          <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs p-12 text-center flex flex-col items-center justify-center gap-3">
            <RefreshCw className="w-9 h-9 text-indigo-600 animate-spin" />
            <h2 className="text-base font-bold text-gray-900">Consultando estado en vivo...</h2>
            <p className="text-xs text-gray-500 max-w-sm">
              Conectando con el servidor para obtener los datos de entrega y conteo de tu pedido.
            </p>
          </div>
        ) : error ? (
          <div className="bg-white rounded-2xl border border-rose-200 shadow-xs p-8 text-center">
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 mx-auto flex items-center justify-center mb-3">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-gray-900 mb-1">Comprobante no encontrado</h2>
            <p className="text-xs text-gray-600 max-w-md mx-auto mb-6">{error}</p>

            {/* Search fallback */}
            <form onSubmit={handleManualSearch} className="max-w-md mx-auto flex gap-2">
              <input
                type="text"
                placeholder="Ingresa tu ID de comprobante..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="flex-1 px-3.5 py-2 border border-gray-300 rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-lg transition flex items-center gap-1.5 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                Buscar
              </button>
            </form>
          </div>
        ) : receipt ? (
          <div className="space-y-6">
            {/* Header Hero Card */}
            <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs p-5 sm:p-6 relative overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-gray-100">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-bold text-indigo-600 uppercase tracking-wider font-mono">
                      Factura {folioNumber}
                    </span>
                    <span className="text-gray-300">•</span>
                    <span className="text-xs text-gray-500 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {receipt.date || new Date().toLocaleDateString("es-ES")}
                    </span>
                  </div>
                  <h1 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
                    Estado de tu Pedido
                  </h1>
                  <p className="text-xs text-gray-600 mt-0.5">
                    Cliente: <strong className="text-gray-800">{receipt.clientName || "Cliente"}</strong>
                  </p>
                </div>

                <div className="sm:text-right">
                  <div className="mb-1 text-[11px] font-bold text-gray-400 uppercase tracking-wider">
                    Estado General
                  </div>
                  {getStatusBadge(effectiveHeroStatus)}
                </div>
              </div>

              {/* Live Info Banner */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500 bg-slate-50/80 rounded-xl p-3 border border-slate-200/60 font-medium">
                <div className="flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${liveConfigured === true ? "bg-emerald-500 animate-pulse" : "bg-indigo-500"}`}></span>
                  <span>
                    {liveConfigured === true
                      ? "Sincronización en vivo con servidores de entrega"
                      : "Seguimiento oficial de tu comprobante ImpulsaNet"}
                  </span>
                </div>
                <div>
                  Última consulta: {lastUpdated.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}
                </div>
              </div>
            </div>

            {/* Service Items with Live + Persisted Tracking Metrics */}
            <div className="space-y-4">
              <h2 className="text-sm font-black text-gray-900 uppercase tracking-wider flex items-center gap-2 px-1">
                <Package className="w-4 h-4 text-indigo-600" />
                Servicios y Progreso de Entrega
              </h2>

              {receipt.services && receipt.services.length > 0 ? (
                receipt.services.map((item: ReceiptItem, idx: number) => {
                  const validIds = getItemOrderIds(item)
                    .map((oid) => (oid || "").replace(/^#/, "").trim())
                    .filter((oid) => /^\d{1,15}$/.test(oid));

                  const matchedLive = validIds
                    .map((oid) => liveMetrics[oid])
                    .filter((m): m is ItemTrackingMetrics => Boolean(m && m.found));

                  const firstLiveAttempt = validIds.length > 0 ? liveMetrics[validIds[0]] : undefined;
                  const qty = Number(item.quantity) || 0;

                  // Resolve authoritative item status:
                  // 1. Live provider metrics when found: true
                  // 2. Receipt's authoritative completed / canceled / garantia status or persisted item.mappedStatus
                  // 3. Normalized receipt.status
                  let itemStatus: ItemTrackingMetrics["mappedStatus"] = "desconocido";
                  if (matchedLive.length > 0) {
                    if (matchedLive.every((m) => m.mappedStatus === "completado")) {
                      itemStatus = "completado";
                    } else if (baseReceiptStatus === "garantia_en_proceso") {
                      itemStatus = "garantia_en_proceso";
                    } else if (matchedLive.some((m) => m.mappedStatus === "parcial")) {
                      itemStatus = "parcial";
                    } else if (matchedLive.some((m) => m.mappedStatus === "procesando")) {
                      itemStatus = "procesando";
                    } else if (matchedLive.some((m) => m.mappedStatus === "en_proceso")) {
                      itemStatus = "en_proceso";
                    } else if (matchedLive.some((m) => m.mappedStatus === "cancelado")) {
                      itemStatus = "cancelado";
                    } else {
                      itemStatus = "en_proceso";
                    }
                  } else if (baseReceiptStatus === "completado") {
                    itemStatus = "completado";
                  } else if (baseReceiptStatus === "cancelado") {
                    itemStatus = "cancelado";
                  } else if (baseReceiptStatus === "garantia_en_proceso") {
                    itemStatus = "garantia_en_proceso";
                  } else if (
                    item.mappedStatus === "completado" ||
                    item.mappedStatus === "en_proceso" ||
                    item.mappedStatus === "procesando" ||
                    item.mappedStatus === "parcial" ||
                    item.mappedStatus === "cancelado"
                  ) {
                    itemStatus = item.mappedStatus;
                  } else if (
                    baseReceiptStatus === "en_proceso" ||
                    baseReceiptStatus === "procesando" ||
                    baseReceiptStatus === "parcial"
                  ) {
                    itemStatus = baseReceiptStatus;
                  } else {
                    itemStatus = "desconocido";
                  }

                  const liveStart =
                    matchedLive.find((m) => m.startCount !== null && m.startCount !== undefined)?.startCount ?? null;
                  const resolvedStartCount: number | null =
                    item.startCount !== null && item.startCount !== undefined
                      ? Number(item.startCount)
                      : liveStart !== null
                      ? Number(liveStart)
                      : receipt.services.length === 1 &&
                        receipt.initialFollowers !== null &&
                        receipt.initialFollowers !== undefined
                      ? Number(receipt.initialFollowers)
                      : null;

                  const hasAllLiveRemains =
                    matchedLive.length > 0 &&
                    matchedLive.every((m) => typeof m.remains === "number" && !isNaN(m.remains));

                  const resolvedRemains: number | null =
                    itemStatus === "completado"
                      ? 0
                      : hasAllLiveRemains
                      ? matchedLive.reduce((sum, m) => sum + Math.max(0, Number(m.remains) || 0), 0)
                      : typeof item.remains === "number" && !isNaN(item.remains)
                      ? Math.max(0, Number(item.remains))
                      : null;

                  const resolvedDelivered: number | null =
                    itemStatus === "completado"
                      ? qty > 0
                        ? qty
                        : null
                      : resolvedRemains !== null && qty > 0
                      ? Math.max(0, qty - resolvedRemains)
                      : typeof item.delivered === "number" && !isNaN(item.delivered)
                      ? Math.max(0, Number(item.delivered))
                      : null;

                  const progress: number | null =
                    itemStatus === "completado"
                      ? 100
                      : resolvedRemains !== null && qty > 0
                      ? Math.min(100, Math.max(0, Math.round(((qty - resolvedRemains) / qty) * 100)))
                      : resolvedDelivered !== null && qty > 0
                      ? Math.min(100, Math.max(0, Math.round((resolvedDelivered / qty) * 100)))
                      : null;

                  const rawStatusLabel =
                    matchedLive.find((m) => m.status)?.status ||
                    matchedLive.find((m) => m.rawStatus)?.rawStatus ||
                    item.rawStatus;

                  const estimatedDeliveryText =
                    matchedLive.find((m) => m.estimatedDelivery)?.estimatedDelivery ||
                    (itemStatus === "completado" ? "Pedido completado con éxito" : null);

                  const serviceTitle =
                    item.socialNetworkName &&
                    item.socialNetworkName.toLowerCase() !== (item.serviceName || "").toLowerCase()
                      ? `${item.socialNetworkName} - ${item.serviceName}`
                      : item.serviceName || item.socialNetworkName || "Servicio";

                  const liveInstagramMetrics = matchedLive.find((m) => m.liveInstagram?.verified)?.liveInstagram;

                  return (
                    <div
                      key={item.id || idx}
                      className="bg-white rounded-2xl border border-gray-200/90 shadow-xs p-5 transition hover:border-indigo-200"
                    >
                      {/* Item Title & Status */}
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-gray-400 font-mono">#{idx + 1}</span>
                            <h3 className="text-base font-bold text-gray-900 leading-snug">
                              {serviceTitle}
                            </h3>
                            {item.isResent && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300">
                                🟡 Reenviado con Garantía
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Status Tag */}
                        <div className="shrink-0">
                          {itemStatus === "completado" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-300">
                              ✅ Completado
                            </span>
                          ) : itemStatus === "cancelado" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-rose-50 text-rose-800 border border-rose-300">
                              🔴 Cancelado
                            </span>
                          ) : itemStatus === "garantia_en_proceso" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-amber-50 text-amber-800 border border-amber-300">
                              🟡 Garantía en Proceso
                            </span>
                          ) : itemStatus === "parcial" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-orange-50 text-orange-800 border border-orange-300">
                              🟠 Parcial
                            </span>
                          ) : itemStatus === "desconocido" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-amber-50 text-amber-800 border border-amber-300">
                              ⏳ Consultando
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-blue-50 text-blue-800 border border-blue-300">
                              🔵 {rawStatusLabel ? formatProviderStatus(rawStatusLabel) : itemStatus === "procesando" ? "Procesando" : "En Curso"}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Unknown Status Notice OR Real Delivery Progress Bar OR Active Known Status Notice */}
                      {itemStatus === "desconocido" ? (
                        <div className="bg-amber-50/70 rounded-xl p-4 border border-amber-200/80 mb-4 space-y-3">
                          <div className="flex items-start gap-2.5 text-xs text-amber-900">
                            <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                            <p className="font-medium leading-relaxed">
                              {firstLiveAttempt?.estimatedDelivery || UNKNOWN_TRACKING_MESSAGE}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={handleRefresh}
                              disabled={refreshing}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-indigo-700 bg-white hover:bg-indigo-50 border border-indigo-200 transition cursor-pointer active:scale-95 disabled:opacity-60"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
                              <span>Reintentar</span>
                            </button>
                            <a
                              href={getSupportWhatsappUrl()}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-emerald-700 bg-white hover:bg-emerald-50 border border-emerald-200 transition cursor-pointer active:scale-95"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>Soporte por WhatsApp</span>
                            </a>
                          </div>
                        </div>
                      ) : progress !== null ? (
                        <div className="bg-slate-50 rounded-xl p-4 border border-slate-200/80 mb-4">
                          <div className="flex items-center justify-between text-xs font-semibold mb-2">
                            <span className="text-gray-700 flex items-center gap-1.5">
                              <TrendingUp className="w-3.5 h-3.5 text-indigo-600" />
                              Progreso de entrega:
                            </span>
                            <span
                              className={`font-mono font-bold ${
                                itemStatus === "completado" ? "text-emerald-700" : "text-blue-700"
                              }`}
                            >
                              {progress}%
                            </span>
                          </div>

                          {/* Progress track */}
                          <div className="w-full bg-gray-200 rounded-full h-2.5 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-700 ${
                                itemStatus === "completado"
                                  ? "bg-emerald-500"
                                  : itemStatus === "cancelado"
                                  ? "bg-rose-500"
                                  : "bg-gradient-to-r from-blue-500 to-indigo-600 animate-pulse"
                              }`}
                              style={{ width: `${progress}%` }}
                            />
                          </div>

                          {estimatedDeliveryText && (
                            <div className="mt-3 flex items-center justify-between text-xs text-gray-500">
                              <span className="flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-gray-400" />
                                Estado de entrega:
                              </span>
                              <span className="font-semibold text-gray-800">
                                {estimatedDeliveryText}
                              </span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div
                          className={`rounded-xl p-3.5 border mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
                            itemStatus === "cancelado"
                              ? "bg-rose-50/70 border-rose-200/80 text-rose-900"
                              : itemStatus === "garantia_en_proceso"
                              ? "bg-amber-50/70 border-amber-200/80 text-amber-900"
                              : itemStatus === "parcial"
                              ? "bg-orange-50/70 border-orange-200/80 text-orange-900"
                              : "bg-blue-50/70 border-blue-200/80 text-blue-900"
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            {itemStatus === "cancelado" ? (
                              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                            ) : (
                              <Clock
                                className={`w-4 h-4 shrink-0 mt-0.5 ${
                                  itemStatus === "garantia_en_proceso"
                                    ? "text-amber-600"
                                    : itemStatus === "parcial"
                                    ? "text-orange-600"
                                    : "text-blue-600"
                                }`}
                              />
                            )}
                            <div>
                              <p className="font-medium leading-relaxed">
                                {itemStatus === "cancelado"
                                  ? "Este servicio fue marcado como cancelado o está en revisión de garantía."
                                  : itemStatus === "garantia_en_proceso"
                                  ? "Tu garantía de reposición está radicada y en proceso para tu cuenta."
                                  : itemStatus === "parcial"
                                  ? "Se realizó una entrega parcial de este servicio. Si necesitas soporte sobre el saldo restante, contáctanos."
                                  : "Tu pedido está en curso de entrega en nuestros servidores."}
                              </p>
                            </div>
                          </div>
                          {itemStatus === "cancelado" || itemStatus === "garantia_en_proceso" || itemStatus === "parcial" ? (
                            <a
                              href={getSupportWhatsappUrl()}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-emerald-700 bg-white hover:bg-emerald-50 border border-emerald-200 transition cursor-pointer shrink-0 self-start sm:self-center"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>Soporte WhatsApp</span>
                            </a>
                          ) : null}
                        </div>
                      )}

                      {/* Live Counter Metrics (Conteo Inicial, Cantidad, Restante) */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                        {/* Conteo Inicial */}
                        <div className="bg-white p-2.5 rounded-xl border border-gray-200/80 shadow-2xs">
                          <span className="text-gray-400 block text-[10px] font-semibold uppercase tracking-wider">
                            Conteo Inicial:
                          </span>
                          <span className="font-mono font-black text-sm text-gray-800 mt-0.5 block">
                            {resolvedStartCount !== null && !isNaN(resolvedStartCount)
                              ? resolvedStartCount.toLocaleString("es-ES")
                              : "—"}
                          </span>
                        </div>

                        {/* Cantidad Solicitada */}
                        <div className="bg-white p-2.5 rounded-xl border border-gray-200/80 shadow-2xs">
                          <span className="text-gray-400 block text-[10px] font-semibold uppercase tracking-wider">
                            Cantidad:
                          </span>
                          <span className="font-mono font-black text-sm text-indigo-700 mt-0.5 block">
                            {qty.toLocaleString("es-ES")}
                          </span>
                        </div>

                        {/* Entregados */}
                        <div className="bg-white p-2.5 rounded-xl border border-gray-200/80 shadow-2xs">
                          <span className="text-gray-400 block text-[10px] font-semibold uppercase tracking-wider">
                            Entregados:
                          </span>
                          <span
                            className={`font-mono font-black text-sm mt-0.5 block ${
                              itemStatus === "completado"
                                ? "text-emerald-700"
                                : itemStatus === "desconocido"
                                ? "text-gray-500"
                                : "text-blue-700"
                            }`}
                          >
                            {resolvedDelivered !== null && !isNaN(resolvedDelivered)
                              ? resolvedDelivered.toLocaleString("es-ES")
                              : "—"}
                          </span>
                        </div>

                        {/* Restantes */}
                        <div className="bg-white p-2.5 rounded-xl border border-gray-200/80 shadow-2xs">
                          <span className="text-gray-400 block text-[10px] font-semibold uppercase tracking-wider">
                            Restantes:
                          </span>
                          <span className="font-mono font-black text-sm text-gray-700 mt-0.5 block">
                            {resolvedRemains !== null && !isNaN(resolvedRemains)
                              ? resolvedRemains.toLocaleString("es-ES")
                              : "—"}
                          </span>
                        </div>
                      </div>

                      {/* Live Network Verification & Conteo en Vivo Card (Adapts to Facebook, TikTok, Instagram, YouTube, etc.) */}
                      {(() => {
                        const network = detectItemNetwork(item, receipt.targetAccount);
                        const rawTarget = item.targetAccount || receipt.targetAccount;
                        const targetUrl = resolveItemUrl(network, rawTarget);
                        const displayTarget = formatAccountDisplay(rawTarget);
                        const hasLiveIg = Boolean(
                          network === "instagram" &&
                          liveInstagramMetrics?.verified &&
                          liveInstagramMetrics.currentFollowers !== null
                        );

                        if (!rawTarget && !resolvedStartCount && itemStatus !== "en_proceso") {
                          return null;
                        }

                        // Network-specific configuration
                        let config = {
                          title: "Conteo y Monitoreo en Vivo",
                          platformName: item.socialNetworkName || "Red Social",
                          badgeBg: "bg-indigo-600 text-white",
                          cardBg: "bg-gradient-to-r from-slate-50 via-indigo-50/40 to-slate-50 border-indigo-200/70",
                          btnClass: "text-indigo-700 bg-white hover:bg-indigo-50 border-indigo-200",
                          btnText: "Ver Enlace",
                          icon: <Zap className="w-4 h-4" />
                        };

                        if (network === "facebook") {
                          config = {
                            title: "Conteo y Monitoreo de Facebook",
                            platformName: "Facebook",
                            badgeBg: "bg-blue-600 text-white",
                            cardBg: "bg-gradient-to-r from-blue-50/90 via-sky-50/50 to-indigo-50/40 border-blue-200/90",
                            btnClass: "text-blue-700 bg-white hover:bg-blue-50 border-blue-200",
                            btnText: "Ver en Facebook",
                            icon: (
                              <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                                <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                              </svg>
                            )
                          };
                        } else if (network === "tiktok") {
                          config = {
                            title: "Conteo y Monitoreo de TikTok",
                            platformName: "TikTok",
                            badgeBg: "bg-slate-900 text-white",
                            cardBg: "bg-gradient-to-r from-slate-100 via-zinc-50 to-cyan-50/40 border-slate-300/80",
                            btnClass: "text-slate-900 bg-white hover:bg-slate-100 border-slate-300",
                            btnText: "Ver en TikTok",
                            icon: (
                              <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                                <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-1.01-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.24 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/>
                              </svg>
                            )
                          };
                        } else if (network === "instagram") {
                          config = {
                            title: "Conteo en Vivo de Instagram",
                            platformName: "Instagram",
                            badgeBg: "bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600 text-white",
                            cardBg: "bg-gradient-to-r from-purple-50 via-pink-50/60 to-indigo-50 border-purple-200/80",
                            btnClass: "text-purple-700 bg-white hover:bg-purple-100/80 border-purple-200",
                            btnText: "Ver en Instagram",
                            icon: <Instagram className="w-4 h-4" />
                          };
                        } else if (network === "youtube") {
                          config = {
                            title: "Conteo y Monitoreo de YouTube",
                            platformName: "YouTube",
                            badgeBg: "bg-red-600 text-white",
                            cardBg: "bg-gradient-to-r from-red-50 via-rose-50/50 to-amber-50/40 border-red-200/80",
                            btnClass: "text-red-700 bg-white hover:bg-red-50 border-red-200",
                            btnText: "Ver en YouTube",
                            icon: <Youtube className="w-4 h-4" />
                          };
                        }

                        return (
                          <div className={`mt-4 p-3.5 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs ${config.cardBg}`}>
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 shadow-xs ${config.badgeBg}`}>
                                {config.icon}
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-gray-900 flex items-center gap-1.5 flex-wrap">
                                  <span>{config.title}</span>
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                    {hasLiveIg ? "Sincronizado en Vivo" : "Monitoreo Activo"}
                                  </span>
                                </div>
                                <div className="text-[11px] text-gray-600 truncate">
                                  {hasLiveIg ? (
                                    <span>
                                      Perfil <strong className="text-purple-800">{displayTarget}</strong>: <strong className="font-mono text-purple-900 font-bold">{liveInstagramMetrics?.currentFollowers?.toLocaleString('es-ES')}</strong> seguidores detectados en vivo.
                                    </span>
                                  ) : rawTarget ? (
                                    <span>
                                      Destino: <strong className="text-gray-900 font-medium">{displayTarget}</strong> ({config.platformName})
                                    </span>
                                  ) : (
                                    <span>
                                      Monitoreo de entrega en tiempo real para {config.platformName}.
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {targetUrl && (
                              <a
                                href={targetUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition shadow-2xs active:scale-95 cursor-pointer shrink-0 ${config.btnClass}`}
                              >
                                <span>{config.btnText}</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  );
                })
              ) : (
                <div className="bg-white p-6 rounded-xl border border-gray-200 text-center text-xs text-gray-500">
                  No hay servicios detallados en este comprobante.
                </div>
              )}
            </div>

            {/* Warranty & Guarantee Card */}
            <div className="bg-gradient-to-br from-indigo-900 to-slate-900 text-white rounded-2xl p-5 sm:p-6 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0 border border-white/20">
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-white">
                    Garantía ImpulsaNet Protegida
                  </h3>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    {receipt.warranty || "Tu compra cuenta con garantía y reposición ante caídas según los términos de servicio."}
                  </p>
                </div>
              </div>
            </div>

            {/* Direct Support & Actions */}
            <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs p-5 sm:p-6 text-center space-y-3">
              <h3 className="text-sm font-bold text-gray-900">¿Tienes alguna pregunta sobre tu pedido?</h3>
              <p className="text-xs text-gray-500 max-w-md mx-auto">
                Nuestro equipo de atención está listo para asistirte con cualquier consulta sobre tu comprobante #{folioNumber}.
              </p>
              
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                {(() => {
                  let cleanWa = (supportWhatsapp || "573208354198").replace(/\D/g, "");
                  if (cleanWa.length === 10 && !cleanWa.startsWith("57")) {
                    cleanWa = "57" + cleanWa;
                  }
                  return (
                    <a
                      href={`https://wa.me/${cleanWa}?text=${encodeURIComponent(`Hola ${businessName}, quisiera consultar el estado de mi pedido con comprobante ${folioNumber}.`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition shadow-xs cursor-pointer active:scale-95"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Consultar por WhatsApp</span>
                    </a>
                  );
                })()}
              </div>
            </div>

            {/* Footer */}
            <footer className="text-center pt-4 text-xs text-gray-400">
              <p>© {new Date().getFullYear()} {businessName} • Sistema de Seguimiento en Vivo</p>
            </footer>
          </div>
        ) : null}
      </main>
    </div>
  );
};
