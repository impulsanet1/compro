/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from "react";
import { useApp } from "../context/AppContext";
import {
  Search,
  User,
  Phone,
  FileText,
  Calendar,
  Inbox,
  MessageSquare,
  Copy,
  Check,
  Gift,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Edit3,
  ChevronLeft,
  ChevronRight,
  Split,
  X,
  Sparkles,
  Zap
} from "lucide-react";
import { Client, Receipt, getClientCode, getNormalizedStatus, isWarrantyForClient, buildReceiptsClientIndex, resolveReceiptWarranty, normalizeContact } from "../types";
import { RepurchaseModal } from "./RepurchaseModal";
import { safeCopyToClipboard } from "../utils";

interface ClientsViewProps {
  onSelectReceipt: (receipt: Receipt, editMode?: boolean) => void;
  onRepeatOrder?: (receipt: Receipt, client?: Client) => void;
}

export const ClientsView: React.FC<ClientsViewProps> = ({ onSelectReceipt, onRepeatOrder }) => {
  const { clients, receipts, supplierWarranties, socialNetworks, updateClientTag, updateClient, reassignClientCode, resolveDuplicateClientCodes, separateReceiptToNewClient, isDarkMode } = useApp();
  const formatCOP = (val: number) => "$" + Math.round(val).toLocaleString("es-CO");

  const [searchText, setSearchText] = useState("");
  const [warrantyFilter, setWarrantyFilter] = useState<"all" | "new_clients" | "eligible_10d" | "recent" | "active_warranty" | "with_history">("all");
  const [repurchaseSocialFilter, setRepurchaseSocialFilter] = useState<string>("all");
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [showRepurchaseModal, setShowRepurchaseModal] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Separation modal state
  const [receiptToSeparate, setReceiptToSeparate] = useState<Receipt | null>(null);
  const [showSeparateModal, setShowSeparateModal] = useState(false);
  const [separateNewName, setSeparateNewName] = useState("");
  const [separateNewPhone, setSeparateNewPhone] = useState("");
  const [isSeparating, setIsSeparating] = useState(false);

  // Edit client modal state
  const [showEditClientModal, setShowEditClientModal] = useState(false);
  const [editClientName, setEditClientName] = useState("");
  const [editClientPhone, setEditClientPhone] = useState("");
  const [editClientCode, setEditClientCode] = useState("");
  const [editClientTag, setEditClientTag] = useState<"Nuevo" | "VIP" | "Frecuente" | undefined>(undefined);
  const [isUpdatingClient, setIsUpdatingClient] = useState(false);
  const [isResolvingDuplicates, setIsResolvingDuplicates] = useState(false);

  // User notification message
  const [userNotification, setUserNotification] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Fast O(N + M) index mapping clients to receipts
  const { clientToReceipts } = useMemo(() => {
    return buildReceiptsClientIndex(clients, receipts);
  }, [clients, receipts]);

  // Reset page when search or filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchText, warrantyFilter, repurchaseSocialFilter]);

  const clientMatchesSocialNetwork = (actualReceipts: Receipt[], targetSn: { id: string; name: string }): boolean => {
    const targetIdLower = targetSn.id.toLowerCase().trim();
    const targetNameLower = targetSn.name.toLowerCase().trim();
    return actualReceipts.some((r) => {
      const receiptTarget = (r.targetAccount || "").toLowerCase();
      return (r.services || []).some((srv) => {
        const srvSnId = (srv.socialNetworkId || "").toLowerCase().trim();
        const srvSnName = (srv.socialNetworkName || "").toLowerCase().trim();
        const srvName = (srv.serviceName || "").toLowerCase().trim();
        const itemTarget = (srv.targetAccount || receiptTarget).toLowerCase();

        if (srvSnId && srvSnId === targetIdLower) return true;
        if (srvSnName && (srvSnName === targetNameLower || srvSnName.includes(targetNameLower))) return true;
        if (targetNameLower && srvName.includes(targetNameLower)) return true;

        if (targetIdLower === "instagram" || targetNameLower.includes("instagram")) {
          if (itemTarget.includes("instagram.com")) return true;
        }
        if (targetIdLower === "facebook" || targetNameLower.includes("facebook")) {
          if (itemTarget.includes("facebook.com") || itemTarget.includes("fb.com") || itemTarget.includes("fb.watch")) return true;
        }
        if (targetIdLower === "tiktok" || targetNameLower.includes("tiktok")) {
          if (itemTarget.includes("tiktok.com")) return true;
        }
        if (targetIdLower === "youtube" || targetNameLower.includes("youtube")) {
          if (itemTarget.includes("youtube.com") || itemTarget.includes("youtu.be")) return true;
        }
        return false;
      });
    });
  };

  // Search and enrich clients logic with fast O(1) receipt lookups
  const enrichedClients = useMemo(() => {
    return clients.map((c, index) => {
      const code = getClientCode(c, index);
      const actualReceipts = clientToReceipts.get(c.id) || [];
      
      const sortedReceipts = [...actualReceipts].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      );
      const lastDate = sortedReceipts.length > 0 ? sortedReceipts[0].date : c.lastPurchaseDate;

      // Calculate days since last purchase
      let daysSinceLastPurchase = -1;
      if (lastDate) {
        try {
          const lastD = new Date(lastDate).getTime();
          const nowD = new Date().getTime();
          if (!isNaN(lastD)) {
            daysSinceLastPurchase = Math.max(0, Math.floor((nowD - lastD) / (1000 * 60 * 60 * 24)));
          }
        } catch {
          daysSinceLastPurchase = -1;
        }
      }

      const isEligibleByDays = daysSinceLastPurchase >= 10;
      const isRecentPurchase = daysSinceLastPurchase >= 0 && daysSinceLastPurchase < 10;

      const sortedAscReceipts = [...actualReceipts].sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
      );
      const firstDate = sortedAscReceipts.length > 0 ? sortedAscReceipts[0].date : (c.lastPurchaseDate || "");

      const totalSpent =
        actualReceipts.length > 0
          ? actualReceipts.reduce((sum, r) => sum + (r.totalCharged || 0), 0)
          : c.totalSpent || 0;
      const effectivePurchaseCount =
        actualReceipts.length > 0
          ? actualReceipts.length
          : c.purchaseCount || (c.receiptIds ? c.receiptIds.length : 0);
      const profitGenerated = actualReceipts.reduce((sum, r) => sum + (r.totalProfit || 0), 0);
      const averagePurchase = effectivePurchaseCount > 0 ? totalSpent / effectivePurchaseCount : 0;
      const numServicesAcquired =
        actualReceipts.length > 0
          ? actualReceipts.reduce((sum, r) => sum + (r.services?.length || 0), 0)
          : effectivePurchaseCount;

      // Match warranties for this client
      const matchedWarranties = supplierWarranties.filter((w) => isWarrantyForClient(c, w, actualReceipts));

      // Check active warranties (either in supplierWarranties active or receipts marked as garantia_en_proceso)
      const activeWarranties = matchedWarranties.filter(
        (w) => w.status === "en_espera" || w.status === "reclamado_nuevamente"
      );
      const receiptsInProcess = actualReceipts.filter(
        (r) => getNormalizedStatus(r.status) === "garantia_en_proceso"
      );

      const hasActiveWarranty = activeWarranties.length > 0 || receiptsInProcess.length > 0;
      const resolvedWarranties = matchedWarranties.filter((w) => w.status === "resuelto");
      const totalWarrantiesCount = matchedWarranties.length + (receiptsInProcess.length > 0 && activeWarranties.length === 0 ? receiptsInProcess.length : 0);
      const isPromoEligible = !hasActiveWarranty && isEligibleByDays;

      return {
        ...c,
        computedCode: code,
        actualPurchaseCount: effectivePurchaseCount,
        actualTotalSpent: totalSpent,
        actualLastPurchaseDate: lastDate,
        daysSinceLastPurchase,
        isEligibleByDays,
        isRecentPurchase,
        isPromoEligible,
        actualFirstPurchaseDate: firstDate,
        actualProfitGenerated: profitGenerated,
        actualAveragePurchase: averagePurchase,
        actualNumServicesAcquired: numServicesAcquired,
        actualReceipts,
        matchedWarranties,
        activeWarranties,
        resolvedWarranties,
        receiptsInProcess,
        hasActiveWarranty,
        totalWarrantiesCount,
        isNewClient: totalSpent > 150000 ? false : (c.tag === "Nuevo" || effectivePurchaseCount <= 1),
        effectiveTag: totalSpent > 300000 ? "VIP" : totalSpent > 150000 ? "Frecuente" : (c.tag && c.tag !== "Mayorista" ? c.tag : "Nuevo")
      };
    });
  }, [clients, clientToReceipts, supplierWarranties]);

  // Filter clients by search query and warranty/promo eligibility filter
  const filteredClients = useMemo(() => {
    const filtered = enrichedClients.filter((c) => {
      if (c.actualPurchaseCount <= 0 && !c.clientCode && !c.name) return false;

      // Filter by warranty/promo eligibility tab
      if (warrantyFilter === "new_clients" && !c.isNewClient) return false;
      if (warrantyFilter === "eligible_10d") {
        if (!c.isPromoEligible) return false;
        if (repurchaseSocialFilter !== "all") {
          const targetSn = socialNetworks.find((sn) => sn.id === repurchaseSocialFilter) || {
            id: repurchaseSocialFilter,
            name: repurchaseSocialFilter,
          };
          if (!clientMatchesSocialNetwork(c.actualReceipts, targetSn)) return false;
        }
      }
      if (warrantyFilter === "recent" && !c.isRecentPurchase) return false;
      if (warrantyFilter === "active_warranty" && !c.hasActiveWarranty) return false;
      if (warrantyFilter === "with_history" && c.totalWarrantiesCount === 0) return false;

      const search = (searchText || "").toLowerCase().trim();
      const searchClean = search.replace(/^[@#]+/, "");
      const matchesReceiptOrOrder = c.actualReceipts.some(
        (r) =>
          (r.consecutive !== undefined && String(r.consecutive).toLowerCase().includes(searchClean)) ||
          (r.targetAccount && r.targetAccount.toLowerCase().includes(searchClean)) ||
          (r.services || []).some((s) => s.orderId && String(s.orderId).toLowerCase().includes(searchClean))
      );

      return (
        search === "" ||
        c.computedCode.toLowerCase().includes(searchClean) ||
        (c.clientCode && c.clientCode.toLowerCase().includes(searchClean)) ||
        (c.name || "").toLowerCase().includes(search) ||
        (c.name || "").toLowerCase().includes(searchClean) ||
        (c.phone && c.phone.toLowerCase().includes(search)) ||
        (c.phone && c.phone.toLowerCase().replace(/^@+/, "").includes(searchClean)) ||
        (c.id && c.id.toLowerCase().includes(searchClean)) ||
        matchesReceiptOrOrder
      );
    });

    return filtered.sort((a, b) => {
      const dateA = a.actualLastPurchaseDate ? new Date(a.actualLastPurchaseDate).getTime() : 0;
      const dateB = b.actualLastPurchaseDate ? new Date(b.actualLastPurchaseDate).getTime() : 0;
      if (dateB !== dateA) {
        return dateB - dateA;
      }
      const numA = parseInt(a.computedCode, 10) || 0;
      const numB = parseInt(b.computedCode, 10) || 0;
      return numB - numA;
    });
  }, [enrichedClients, searchText, warrantyFilter, repurchaseSocialFilter, socialNetworks]);

  // Pagination for clients list to handle hundreds or thousands of clients smoothly
  const totalPages = Math.max(1, Math.ceil(filteredClients.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedClients = useMemo(() => {
    if (pageSize >= 9999) return filteredClients;
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredClients.slice(start, start + pageSize);
  }, [filteredClients, safeCurrentPage, pageSize]);

  // Overall warranty & promo stats for quick summary bar
  const clientsWarrantyStats = useMemo(() => {
    const totalBuyers = enrichedClients.filter((c) => c.actualPurchaseCount > 0 || Boolean(c.clientCode));
    const newClients = totalBuyers.filter((c) => c.isNewClient);
    const withActiveWarranty = totalBuyers.filter((c) => c.hasActiveWarranty);
    const withWarrantyHistory = totalBuyers.filter((c) => c.totalWarrantiesCount > 0 && !c.hasActiveWarranty);
    const eligible10Days = totalBuyers.filter((c) => c.isPromoEligible);
    const recentPurchases = totalBuyers.filter((c) => !c.hasActiveWarranty && c.isRecentPurchase);

    const eligibleBySocial = socialNetworks.map((sn) => ({
      id: sn.id,
      name: sn.name,
      count: eligible10Days.filter((c) => clientMatchesSocialNetwork(c.actualReceipts, sn)).length,
    }));

    return {
      total: totalBuyers.length,
      newClients: newClients.length,
      withActiveWarranty: withActiveWarranty.length,
      withWarrantyHistory: withWarrantyHistory.length,
      eligible10Days: eligible10Days.length,
      recentPurchases: recentPurchases.length,
      eligibleBySocial,
    };
  }, [enrichedClients, socialNetworks]);

  // Auto select first client (most recent buyer) if none is selected
  useEffect(() => {
    if (!selectedClientId && filteredClients.length > 0) {
      setSelectedClientId(filteredClients[0].id);
    }
  }, [filteredClients, selectedClientId]);

  // Compute WhatsApp Client Code tracking (only the last used code)
  const whatsappCodeStats = useMemo(() => {
    let maxCodeNum = 0;
    let lastClientName = "";

    enrichedClients.forEach((c) => {
      const num = parseInt(c.computedCode, 10);
      if (!isNaN(num) && num > maxCodeNum) {
        maxCodeNum = num;
        lastClientName = c.name;
      }
    });

    clients.forEach((c, idx) => {
      const codeStr = getClientCode(c, idx);
      const num = parseInt(codeStr, 10);
      if (!isNaN(num) && num > maxCodeNum) {
        maxCodeNum = num;
        lastClientName = c.name;
      }
    });

    const lastCodeStr = maxCodeNum > 0 ? String(maxCodeNum).padStart(4, "0") : "0000";

    return {
      lastCodeStr,
      lastClientName
    };
  }, [enrichedClients, clients]);

  // Detect duplicate contact groups (same person registered multiple times)
  const duplicateContactGroups = useMemo(() => {
    const contactMap = new Map<string, Client[]>();
    clients.forEach((c) => {
      const norm = normalizeContact(c.phone);
      if (norm.type !== "none") {
        const key = `${norm.type}:${norm.key}`;
        if (!contactMap.has(key)) contactMap.set(key, []);
        contactMap.get(key)!.push(c);
      }
    });
    const res: Array<{ contact: string; clients: Client[] }> = [];
    contactMap.forEach((cList, contact) => {
      if (cList.length > 1) {
        res.push({ contact, clients: cList });
      }
    });
    return res;
  }, [clients]);

  // Detect any clients sharing the same code (e.g., ID 0083 assigned to two people)
  const duplicateGroups = useMemo(() => {
    const codeMap = new Map<string, Client[]>();
    clients.forEach((c) => {
      const cd = (c.clientCode || "").trim().padStart(4, "0");
      if (cd && cd !== "0000") {
        if (!codeMap.has(cd)) codeMap.set(cd, []);
        codeMap.get(cd)!.push(c);
      }
    });
    const res: Array<{ code: string; clients: Client[] }> = [];
    codeMap.forEach((cList, code) => {
      if (cList.length > 1) {
        res.push({ code, clients: cList });
      }
    });
    return res;
  }, [clients]);

  const hasAnyDuplicates = duplicateGroups.length > 0 || duplicateContactGroups.length > 0;

  const handleResolveDuplicates = async () => {
    setIsResolvingDuplicates(true);
    try {
      const codeRes = await resolveDuplicateClientCodes();
      setUserNotification({
        type: "success",
        message: codeRes.resolvedCount > 0
          ? `¡Clientes unificados! Se fusionaron y reasignaron ${codeRes.resolvedCount} perfil(es)/código(s) en conflicto.`
          : "Todos los clientes tienen perfiles e IDs únicos y verificados sin duplicados."
      });
    } catch (err: any) {
      setUserNotification({
        type: "error",
        message: err?.message || "No se pudo resolver el conflicto de duplicados."
      });
    } finally {
      setIsResolvingDuplicates(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    await safeCopyToClipboard(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2500);
  };

  // Find currently selected client object
  const selectedClient = useMemo(() => {
    if (!selectedClientId) return null;
    return enrichedClients.find((c) => c.id === selectedClientId) || null;
  }, [enrichedClients, selectedClientId]);

  // Find receipts that belong to the selected client (sorted by date descending)
  const clientReceipts = useMemo(() => {
    if (!selectedClient) return [];
    return [...selectedClient.actualReceipts].sort((a, b) => {
      const timeA = a.date ? new Date(a.date).getTime() : 0;
      const timeB = b.date ? new Date(b.date).getTime() : 0;
      if (timeB !== timeA) return timeB - timeA;
      return (b.consecutive || 0) - (a.consecutive || 0);
    });
  }, [selectedClient]);

  // Format date helper
  const formatDateSimple = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString("es-ES", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 py-2">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className={`text-xl font-bold tracking-tight ${isDarkMode ? "text-white" : "text-gray-900"}`}>
            Directorio e Historial de Clientes
          </h2>
          <p className={`text-xs mt-1 ${isDarkMode ? "text-slate-400" : "text-gray-500"}`}>
            Control de compras, estado de garantías y aptitud para promociones
          </p>
        </div>
      </div>

      {/* Notice Card: WhatsApp Client Code Control */}
      <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-700 rounded-2xl p-4 sm:p-5 text-white shadow-md border border-emerald-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-white/10 backdrop-blur-md flex items-center justify-center shrink-0 border border-white/20 shadow-inner">
            <MessageSquare className="w-5 h-5 text-emerald-200" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-200 bg-white/15 px-2 py-0.5 rounded-full">
                Control WhatsApp
              </span>
              <span className="text-xs text-emerald-100">
                Guardado de Contactos
              </span>
            </div>
            <h3 className="text-sm sm:text-base font-bold mt-0.5 flex items-center gap-1.5 flex-wrap">
              <span>Último Código Utilizado:</span>
              <span className="font-mono bg-white/20 px-2 py-0.5 rounded font-black text-white">#{whatsappCodeStats.lastCodeStr}</span>
              {whatsappCodeStats.lastClientName && (
                <span className="text-xs font-medium text-emerald-100 opacity-90">({whatsappCodeStats.lastClientName})</span>
              )}
            </h3>
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleCopyCode(whatsappCodeStats.lastCodeStr)}
          className="flex items-center gap-1.5 text-xs font-extrabold bg-white text-emerald-800 hover:bg-emerald-50 active:scale-95 transition px-3.5 py-2 rounded-lg shadow-sm cursor-pointer shrink-0"
          title="Copiar último código utilizado"
        >
          {copiedCode === whatsappCodeStats.lastCodeStr ? (
            <>
              <Check className="w-4 h-4 text-emerald-600" />
              <span>¡Copiado!</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4" />
              <span>Copiar #{whatsappCodeStats.lastCodeStr}</span>
            </>
          )}
        </button>
      </div>

      {/* Alerta Destacada para Clientes e IDs Duplicados */}
      {hasAnyDuplicates && (
        <div className="bg-amber-500/10 dark:bg-amber-950/40 border-2 border-amber-500/40 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3 animate-in fade-in">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                  {duplicateContactGroups.length > 0 && duplicateGroups.length > 0
                    ? `Perfiles Duplicados Detectados: ${duplicateContactGroups.length} cliente(s) con mismo contacto y ${duplicateGroups.length} IDs compartidos`
                    : duplicateContactGroups.length > 0
                    ? `Perfiles Duplicados Detectados: ${duplicateContactGroups.length} cliente(s) registrados más de una vez con el mismo contacto`
                    : `Conflicto Detectado: ${duplicateGroups.length === 1 ? `Hay 2 personas con el ID #${duplicateGroups[0].code}` : "Existen clientes con IDs duplicados"}`}
                </h4>
                <p className="text-xs text-amber-800/80 dark:text-amber-300/80 mt-0.5">
                  Puedes unificar y resolver los duplicados en 1 solo clic. El sistema fusionará todas las compras, comprobantes y garantías en un perfil único consolidado, preservando su código e historial de datos intacto.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isResolvingDuplicates}
              onClick={handleResolveDuplicates}
              className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs shadow-md transition active:scale-95 shrink-0 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {isResolvingDuplicates ? "Unificando..." : "Unificar y Resolver en 1 Clic"}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            {duplicateContactGroups.map((group) => (
              <div key={group.contact} className="bg-white/90 dark:bg-slate-900/90 border border-amber-300 dark:border-amber-800/60 rounded-xl p-3 text-xs space-y-2">
                <div className="flex items-center justify-between font-bold text-slate-800 dark:text-slate-100">
                  <span className="font-mono bg-indigo-100 dark:bg-indigo-950 px-2 py-0.5 rounded text-indigo-800 dark:text-indigo-300 font-extrabold">
                    Contacto: {group.contact}
                  </span>
                  <span className="text-[11px] text-amber-700 dark:text-amber-400 font-bold">
                    {group.clients.length} perfiles repetidos
                  </span>
                </div>
                <div className="space-y-1.5 pl-1">
                  {group.clients.map((c, i) => (
                    <div key={c.id} className="flex items-center justify-between gap-2 text-[11px] text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 p-1.5 rounded-lg border border-slate-200/50 dark:border-slate-700/50">
                      <span className="font-semibold truncate">
                        {i + 1}. {c.name} {c.clientCode ? `(#${c.clientCode})` : ""} - {c.phone}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {duplicateGroups.map((group) => (
              <div key={group.code} className="bg-white/90 dark:bg-slate-900/90 border border-amber-300 dark:border-amber-800/60 rounded-xl p-3 text-xs space-y-2">
                <div className="flex items-center justify-between font-bold text-slate-800 dark:text-slate-100">
                  <span className="font-mono bg-amber-100 dark:bg-amber-950 px-2 py-0.5 rounded text-amber-800 dark:text-amber-300 font-extrabold">
                    ID #{group.code}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {group.clients.length} personas comparten este código
                  </span>
                </div>
                <div className="space-y-1.5 pl-1">
                  {group.clients.map((c, i) => (
                    <div key={c.id} className="flex items-center justify-between gap-2 text-[11px] text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 p-1.5 rounded-lg border border-slate-200/50 dark:border-slate-700/50">
                      <span className="font-semibold truncate">
                        {i + 1}. {c.name} {c.phone ? `(${c.phone})` : ""}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedClientId(c.id);
                          setEditClientName(c.name);
                          setEditClientPhone(c.phone);
                          setEditClientTag(c.tag as any);
                          setEditClientCode(group.code);
                          setShowEditClientModal(true);
                        }}
                        className="text-indigo-600 dark:text-indigo-400 hover:underline font-bold text-[10px] shrink-0 cursor-pointer"
                      >
                        ✏️ Cambiar ID
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Promotional & Warranty Eligibility Filter Banner */}
      <div className={`p-3 rounded-2xl border space-y-2.5 ${
        isDarkMode ? "bg-slate-900/90 border-slate-800" : "bg-white border-gray-200"
      }`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className={`text-xs font-bold ${isDarkMode ? "text-slate-300" : "text-gray-700"}`}>
              Filtro de Promociones:
            </span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setWarrantyFilter("all");
                setRepurchaseSocialFilter("all");
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                warrantyFilter === "all"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : isDarkMode
                  ? "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
            >
              Todos ({clientsWarrantyStats.total})
            </button>

            <button
              type="button"
              onClick={() => {
                setWarrantyFilter("new_clients");
                setRepurchaseSocialFilter("all");
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                warrantyFilter === "new_clients"
                  ? "bg-teal-600 text-white shadow-xs"
                  : isDarkMode
                  ? "bg-teal-950/60 text-teal-300 border border-teal-800 hover:bg-teal-900/80"
                  : "bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100"
              }`}
              title="Clientes nuevos registrados recientemente con etiqueta Nuevo"
            >
              <span>🌱 Nuevos ({clientsWarrantyStats.newClients})</span>
            </button>

            <button
              type="button"
              onClick={() => setWarrantyFilter("eligible_10d")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                warrantyFilter === "eligible_10d"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : isDarkMode
                  ? "bg-emerald-950/60 text-emerald-300 border border-emerald-800 hover:bg-emerald-900/80"
                  : "bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
              }`}
              title="Clientes que compraron hace 10 o más días y no tienen garantías activas (100% listos para promo de recompra)"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>🟢 Listos Recompra (≥10d: {clientsWarrantyStats.eligible10Days})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setWarrantyFilter("recent");
                setRepurchaseSocialFilter("all");
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                warrantyFilter === "recent"
                  ? "bg-sky-600 text-white shadow-xs"
                  : isDarkMode
                  ? "bg-sky-950/60 text-sky-300 border border-sky-800 hover:bg-sky-900/80"
                  : "bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100"
              }`}
              title="Clientes que compraron recientemente (hace menos de 10 días). En período de entrega/servicio."
            >
              <Clock className="w-3.5 h-3.5 text-sky-400" />
              <span>🔵 Compras Recientes (&lt;10d: {clientsWarrantyStats.recentPurchases})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setWarrantyFilter("active_warranty");
                setRepurchaseSocialFilter("all");
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                warrantyFilter === "active_warranty"
                  ? "bg-rose-600 text-white shadow-xs"
                  : isDarkMode
                  ? "bg-rose-950/60 text-rose-300 border border-rose-800 hover:bg-rose-900/80"
                  : "bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100"
              }`}
              title="Clientes con garantía activa en curso (No recomendado enviar promociones)"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>🔴 Garantía Activa ({clientsWarrantyStats.withActiveWarranty})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setWarrantyFilter("with_history");
                setRepurchaseSocialFilter("all");
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                warrantyFilter === "with_history"
                  ? "bg-amber-600 text-white shadow-xs"
                  : isDarkMode
                  ? "bg-amber-950/60 text-amber-300 border border-amber-800 hover:bg-amber-900/80"
                  : "bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100"
              }`}
              title="Clientes que han tenido garantías resueltas en el pasado"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>🟡 Con Historial ({clientsWarrantyStats.withWarrantyHistory})</span>
            </button>
          </div>
        </div>

        {/* Social Network sub-filter specifically for Listos Recompra */}
        {warrantyFilter === "eligible_10d" && (
          <div className={`pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 ${
            isDarkMode ? "border-slate-800" : "border-emerald-100"
          }`}>
            <span className={`text-[11px] font-bold ${isDarkMode ? "text-emerald-300" : "text-emerald-800"}`}>
              Filtrar Listos Recompra solo por Red Social:
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setRepurchaseSocialFilter("all")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  repurchaseSocialFilter === "all"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : isDarkMode
                    ? "bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700"
                    : "bg-emerald-50/70 text-emerald-900 hover:bg-emerald-100 border border-emerald-200"
                }`}
              >
                Todas las redes ({clientsWarrantyStats.eligible10Days})
              </button>
              {clientsWarrantyStats.eligibleBySocial.map((sn) => (
                <button
                  key={sn.id}
                  type="button"
                  onClick={() => setRepurchaseSocialFilter(sn.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    repurchaseSocialFilter === sn.id
                      ? "bg-emerald-600 text-white shadow-xs"
                      : isDarkMode
                      ? "bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700"
                      : "bg-white text-gray-700 hover:bg-emerald-50 border border-gray-200"
                  }`}
                >
                  {sn.name} ({sn.count})
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Clients List */}
        <div className={`lg:col-span-5 rounded-xl border shadow-[0_1px_3px_rgba(0,0,0,0.05)] overflow-hidden flex flex-col h-[650px] ${
          isDarkMode ? "bg-slate-900/95 border-slate-800" : "bg-white border-gray-200"
        }`}>
          {/* Search bar inside list */}
          <div className={`p-4 border-b ${
            isDarkMode ? "bg-slate-850 border-slate-800" : "bg-gray-50/50 border-gray-150"
          }`}>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className="h-4 w-4 text-indigo-500" />
              </div>
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Buscar cliente por ID (ej. 0001), nombre o WhatsApp..."
                className={`block w-full pl-10 pr-3 py-1.5 border rounded-lg text-xs transition focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 ${
                  isDarkMode
                    ? "bg-slate-800 border-slate-700 text-white placeholder-slate-500 focus:border-indigo-400"
                    : "bg-white border-gray-200 text-gray-800 placeholder-gray-400 focus:border-indigo-500"
                }`}
              />
            </div>
          </div>

          {/* List items scrollable container */}
          <div className={`flex-1 overflow-y-auto divide-y ${
            isDarkMode ? "divide-slate-850" : "divide-gray-100"
          }`}>
            {filteredClients.length === 0 ? (
              <div className={`py-16 text-center text-xs ${isDarkMode ? "text-slate-500" : "text-gray-400"}`}>
                <Inbox className={`w-8 h-8 mx-auto mb-2 ${isDarkMode ? "text-slate-600" : "text-gray-300"}`} />
                No se encontraron clientes con este filtro.
              </div>
            ) : (
              paginatedClients.map((client) => {
                const isSelected = selectedClientId === client.id;
                return (
                  <div
                    key={client.id}
                    onClick={() => setSelectedClientId(client.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedClientId(client.id);
                      }
                    }}
                    className={`w-full text-left p-3.5 transition flex items-center justify-between group cursor-pointer ${
                      isSelected
                        ? isDarkMode
                          ? "bg-indigo-950/60 border-l-4 border-indigo-500"
                          : "bg-indigo-50/60 border-l-4 border-indigo-600"
                        : isDarkMode
                          ? "hover:bg-slate-850/60"
                          : "hover:bg-gray-50/50"
                    }`}
                  >
                    <div className="space-y-1.5 pr-3 truncate flex-1">
                      <div className={`text-xs font-bold flex items-center gap-1.5 flex-wrap ${
                        isDarkMode ? "text-white" : "text-gray-900"
                      }`}>
                        <span className={`font-mono text-[10px] font-extrabold px-1.5 py-0.5 rounded border shrink-0 ${
                          isDarkMode
                            ? "text-indigo-300 bg-indigo-950 border-indigo-800"
                            : "text-indigo-700 bg-indigo-50 border-indigo-100/80"
                        }`}>
                          ID: {client.computedCode}
                        </span>
                        <User className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                        <span className="truncate">{client.name}</span>
                        {(client.effectiveTag || client.tag || client.isNewClient) && (
                          <span className={`text-[8px] px-1.5 py-0.5 rounded-sm font-extrabold border shrink-0 ${
                            (client.effectiveTag || client.tag) === "VIP" ? (isDarkMode ? "bg-purple-950 text-purple-300 border-purple-800" : "bg-purple-100 text-purple-800 border-purple-200") :
                            (client.effectiveTag || client.tag) === "Frecuente" ? (isDarkMode ? "bg-blue-950 text-blue-300 border-blue-800" : "bg-blue-100 text-blue-800 border-blue-200") :
                            (isDarkMode ? "bg-emerald-950/80 text-emerald-300 border-emerald-700" : "bg-emerald-100 text-emerald-800 border-emerald-300")
                          }`}>
                            {(client.effectiveTag || client.tag) === "VIP" ? "💎 VIP" : (client.effectiveTag || client.tag) === "Frecuente" ? "⭐ Frecuente" : "🌱 Nuevo"}
                          </span>
                        )}
                      </div>

                      {/* Phone & Promo/Warranty Status Badges */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className={`text-[10px] font-mono flex items-center gap-1 ${
                          isDarkMode ? "text-slate-400" : "text-gray-500"
                        }`}>
                          <Phone className="w-3 h-3 text-gray-400" />
                          {client.phone}
                        </div>

                        {/* Warranty & Days Status Tag */}
                        {client.hasActiveWarranty ? (
                          <span className={`inline-flex items-center gap-1 text-[9px] font-extrabold px-1.5 py-0.5 rounded border ${
                            isDarkMode ? "bg-rose-950/80 text-rose-300 border-rose-800" : "bg-rose-50 text-rose-700 border-rose-200"
                          }`}>
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                            Garantía Activa
                          </span>
                        ) : client.isRecentPurchase ? (
                          <span className={`inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                            isDarkMode ? "bg-sky-950/60 text-sky-300 border-sky-800" : "bg-sky-50 text-sky-700 border-sky-200"
                          }`}>
                            <Clock className="w-2.5 h-2.5 text-sky-400" />
                            <span>Compra Reciente ({client.daysSinceLastPurchase}d)</span>
                          </span>
                        ) : client.isPromoEligible ? (
                          <span className={`inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                            isDarkMode ? "bg-emerald-950/50 text-emerald-400 border-emerald-800/80" : "bg-emerald-50 text-emerald-700 border-emerald-200"
                          }`}>
                            <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400" />
                            <span>Listo Promo ({client.daysSinceLastPurchase}d)</span>
                          </span>
                        ) : (
                          <span className={`inline-flex items-center gap-1 text-[9px] font-medium px-1.5 py-0.5 rounded border ${
                            isDarkMode ? "bg-slate-800 text-slate-400 border-slate-700" : "bg-gray-100 text-gray-600 border-gray-200"
                          }`}>
                            Sin compras recientes
                          </span>
                        )}

                        {client.totalWarrantiesCount > 0 && !client.hasActiveWarranty && (
                          <span className={`inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                            isDarkMode ? "bg-amber-950/70 text-amber-300 border-amber-800" : "bg-amber-50 text-amber-800 border-amber-200"
                          }`}>
                            🟡 {client.resolvedWarranties.length} Resuelta{client.resolvedWarranties.length !== 1 ? "s" : ""}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <div className={`text-xs font-mono font-bold ${
                          isDarkMode ? "text-white" : "text-gray-900"
                        }`}>
                          {formatCOP(client.actualTotalSpent)}
                        </div>
                        <div className={`text-[9px] uppercase tracking-wider font-semibold ${
                          isDarkMode ? "text-slate-400" : "text-gray-400"
                        }`}>
                          {client.actualPurchaseCount} {client.actualPurchaseCount === 1 ? "compra" : "compras"}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedClientId(client.id);
                          setShowRepurchaseModal(true);
                        }}
                        className={`p-1.5 rounded-lg border transition cursor-pointer shadow-2xs ${
                          client.hasActiveWarranty
                            ? isDarkMode
                              ? "bg-rose-950/70 hover:bg-rose-900 border-rose-800 text-rose-300"
                              : "bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-800"
                            : client.isRecentPurchase
                            ? isDarkMode
                              ? "bg-sky-950/70 hover:bg-sky-900 border-sky-800 text-sky-300"
                              : "bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-800"
                            : isDarkMode
                              ? "bg-emerald-950/70 hover:bg-emerald-900 border-emerald-800 text-emerald-300"
                              : "bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800"
                        }`}
                        title={
                          client.hasActiveWarranty
                            ? `Atención: ${client.name} tiene una garantía activa en curso`
                            : client.isRecentPurchase
                            ? `Compra reciente (${client.daysSinceLastPurchase} días). Crear oferta o seguimiento para ${client.name}`
                            : `Crear oferta de recompra para ${client.name}`
                        }
                      >
                        <Gift className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Pagination Footer */}
          {filteredClients.length > 0 && (
            <div className={`px-4 py-2.5 border-t flex items-center justify-between text-xs select-none ${
              isDarkMode ? "bg-slate-850 border-slate-800 text-slate-300" : "bg-gray-50 border-gray-150 text-gray-600"
            }`}>
              <div className="flex items-center gap-1.5 text-[11px]">
                <span>Pág.</span>
                <span className="font-bold">{safeCurrentPage}</span>
                <span>de</span>
                <span className="font-bold">{totalPages}</span>
                <span className={`text-[10px] ml-1 ${isDarkMode ? "text-slate-500" : "text-gray-400"}`}>
                  ({filteredClients.length} clientes)
                </span>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className={`text-[11px] py-0.5 px-1.5 rounded border focus:outline-hidden ${
                    isDarkMode ? "bg-slate-800 border-slate-700 text-slate-200" : "bg-white border-gray-200 text-gray-700"
                  }`}
                  title="Clientes por página"
                >
                  <option value={25}>25 / pág</option>
                  <option value={50}>50 / pág</option>
                  <option value={100}>100 / pág</option>
                  <option value={99999}>Todos</option>
                </select>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safeCurrentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className={`p-1 rounded border transition disabled:opacity-30 disabled:cursor-not-allowed ${
                      isDarkMode
                        ? "bg-slate-800 border-slate-700 hover:bg-slate-700 text-slate-200"
                        : "bg-white border-gray-200 hover:bg-gray-100 text-gray-700"
                    }`}
                    title="Página anterior"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={safeCurrentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className={`p-1 rounded border transition disabled:opacity-30 disabled:cursor-not-allowed ${
                      isDarkMode
                        ? "bg-slate-800 border-slate-700 hover:bg-slate-700 text-slate-200"
                        : "bg-white border-gray-200 hover:bg-gray-100 text-gray-700"
                    }`}
                    title="Página siguiente"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Client details and order history */}
        <div className="lg:col-span-7 space-y-6">
          {userNotification && (
            <div className={`p-3.5 rounded-xl border flex items-center justify-between text-xs font-semibold animate-fade-in ${
              userNotification.type === "success"
                ? isDarkMode
                  ? "bg-emerald-950/80 border-emerald-700 text-emerald-200"
                  : "bg-emerald-50 border-emerald-200 text-emerald-800"
                : isDarkMode
                ? "bg-rose-950/80 border-rose-700 text-rose-200"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}>
              <div className="flex items-center gap-2">
                {userNotification.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                )}
                <span>{userNotification.message}</span>
              </div>
              <button
                onClick={() => setUserNotification(null)}
                className="opacity-70 hover:opacity-100 p-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {selectedClient ? (
            <div className="space-y-6">
              {/* Client Profile Box */}
              <div className={`rounded-xl border p-6 shadow-[0_1px_3px_rgba(0,0,0,0.05)] space-y-5 ${
                isDarkMode ? "bg-slate-900/95 border-slate-800 text-slate-100" : "bg-white border-gray-200 text-gray-900"
              }`}>
                <div className="flex justify-between items-start">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className={`text-[9px] font-bold uppercase tracking-widest ${
                        isDarkMode ? "text-indigo-400" : "text-indigo-600"
                      }`}>Ficha de Cliente</span>
                      <span className={`font-mono text-xs font-extrabold px-2 py-0.5 rounded-md border shadow-2xs ${
                        isDarkMode
                          ? "text-indigo-300 bg-indigo-950 border-indigo-800"
                          : "text-indigo-800 bg-indigo-50/80 border-indigo-200/60"
                      }`}>
                        ID: {selectedClient.computedCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditClientName(selectedClient.name);
                          setEditClientPhone(selectedClient.phone);
                          setEditClientTag(selectedClient.tag as any);
                          setEditClientCode(selectedClient.computedCode);
                          setShowEditClientModal(true);
                        }}
                        className="text-[10px] text-indigo-600 dark:text-indigo-400 hover:underline font-bold cursor-pointer"
                        title="Cambiar o corregir código ID de este cliente"
                      >
                        ✏️ Modificar ID
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className={`text-lg font-bold ${isDarkMode ? "text-white" : "text-gray-950"}`}>{selectedClient.name}</h3>
                      {(selectedClient.effectiveTag || selectedClient.tag || selectedClient.isNewClient) && (
                        <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md border ${
                          (selectedClient.effectiveTag || selectedClient.tag) === "VIP" ? (isDarkMode ? "bg-purple-950 text-purple-300 border-purple-800" : "bg-purple-100 text-purple-800 border-purple-200") :
                          (selectedClient.effectiveTag || selectedClient.tag) === "Frecuente" ? (isDarkMode ? "bg-blue-950 text-blue-300 border-blue-800" : "bg-blue-100 text-blue-800 border-blue-200") :
                          (isDarkMode ? "bg-emerald-950/80 text-emerald-300 border-emerald-700" : "bg-emerald-100 text-emerald-800 border-emerald-300")
                        }`}>
                          {(selectedClient.effectiveTag || selectedClient.tag) === "VIP" ? "💎 VIP (> $300k)" : (selectedClient.effectiveTag || selectedClient.tag) === "Frecuente" ? "⭐ Frecuente (> $150k)" : "🌱 Nuevo"}
                        </span>
                      )}
                    </div>
                    <p className={`text-xs font-mono flex items-center gap-1 mt-0.5 ${
                      isDarkMode ? "text-slate-400" : "text-gray-500"
                    }`}>
                      <Phone className="w-3.5 h-3.5 text-gray-400" />
                      <span>{selectedClient.phone}</span>
                    </p>

                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      <button
                        type="button"
                        id="btn-open-client-repurchase"
                        onClick={() => setShowRepurchaseModal(true)}
                        className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-3.5 py-1.5 rounded-lg transition active:scale-95 cursor-pointer shadow-sm ${
                          selectedClient.hasActiveWarranty
                            ? "bg-rose-600 hover:bg-rose-700 text-white"
                            : selectedClient.isRecentPurchase
                            ? "bg-sky-600 hover:bg-sky-700 text-white"
                            : "bg-emerald-600 hover:bg-emerald-500 text-white"
                        }`}
                        title={
                          selectedClient.hasActiveWarranty
                            ? "Atención: este cliente tiene garantía activa"
                            : selectedClient.isRecentPurchase
                            ? `Compra reciente hace ${selectedClient.daysSinceLastPurchase} días (Recomendado esperar 10 días)`
                            : "Crear oferta promocional de recompra"
                        }
                      >
                        <Gift className="w-3.5 h-3.5" />
                        <span>Oferta de Recompra (Promo)</span>
                      </button>

                      {onRepeatOrder && clientReceipts.length > 0 && (
                        <button
                          type="button"
                          id="btn-repeat-last-client-order"
                          onClick={() => onRepeatOrder(clientReceipts[0], selectedClient)}
                          className="inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1.5 rounded-lg transition active:scale-95 cursor-pointer shadow-sm bg-indigo-600 hover:bg-indigo-500 text-white"
                          title={`Repetir el último pedido (#${clientReceipts[0].consecutive}) en 1 clic`}
                        >
                          <Zap className="w-3.5 h-3.5 text-amber-300" />
                          <span>Repetir Último Pedido</span>
                        </button>
                      )}

                      <a
                        href={`https://wa.me/${(selectedClient.phone || '').replace(/\D/g, '').length === 10 && !(selectedClient.phone || '').replace(/\D/g, '').startsWith('57') ? '57' + (selectedClient.phone || '').replace(/\D/g, '') : (selectedClient.phone || '').replace(/\D/g, '')}?text=${encodeURIComponent(`Hola ${(selectedClient.name || 'Cliente').split(' ')[0]}! 👋 Te saludamos de ImpulsaNet. ¿En qué podemos ayudarte hoy?`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg transition active:scale-95 cursor-pointer shadow-2xs border ${
                          isDarkMode
                            ? "bg-slate-800 hover:bg-slate-750 border-slate-700 text-slate-300"
                            : "bg-gray-50 hover:bg-gray-100 border-gray-200 text-gray-700"
                        }`}
                      >
                        <Phone className="w-3.5 h-3.5 text-gray-400" />
                        <span>Chat Libre</span>
                      </a>

                      <button
                        type="button"
                        id="btn-open-edit-client-profile"
                        onClick={() => {
                          setEditClientName(selectedClient.name);
                          setEditClientPhone(selectedClient.phone);
                          setEditClientTag(selectedClient.tag as any);
                          setEditClientCode(selectedClient.computedCode);
                          setShowEditClientModal(true);
                        }}
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg transition active:scale-95 cursor-pointer shadow-2xs border ${
                          isDarkMode
                            ? "bg-indigo-950/60 hover:bg-indigo-900/80 border-indigo-700 text-indigo-200"
                            : "bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-800"
                        }`}
                        title="Editar Nombre, Teléfono o Etiqueta de este cliente"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-indigo-500" />
                        <span>Editar Datos</span>
                      </button>

                      <div className="flex items-center gap-1">
                        <span className={`text-[10px] font-bold uppercase ${
                          isDarkMode ? "text-slate-400" : "text-gray-400"
                        }`}>Etiqueta:</span>
                        <select
                          value={selectedClient.tag || (selectedClient.isNewClient ? "Nuevo" : "")}
                          onChange={async (e) => {
                            const newTag = e.target.value;
                            try {
                              await updateClientTag(selectedClient.id, newTag);
                            } catch (err) {
                              console.error("Error updating client tag:", err);
                            }
                          }}
                          className={`text-[11px] font-semibold rounded-md border px-2 py-0.5 focus:outline-hidden cursor-pointer ${
                            isDarkMode
                              ? "bg-slate-800 border-slate-700 text-slate-200"
                              : "bg-white border-gray-200 text-gray-800"
                          }`}
                        >
                          <option value="">Automática por compras</option>
                          <option value="VIP">💎 VIP (&gt; $300.000)</option>
                          <option value="Frecuente">⭐ Frecuente (&gt; $150.000)</option>
                          <option value="Nuevo">🌱 Nuevo (&le; $150.000)</option>
                        </select>
                      </div>
                    </div>
                  </div>
                  <div className={`rounded-xl p-3 text-center border ${
                    isDarkMode
                      ? "bg-indigo-950/80 text-indigo-300 border-indigo-800"
                      : "bg-indigo-50 text-indigo-700 border-indigo-100/50"
                  }`}>
                    <div className={`text-[9px] font-bold uppercase tracking-wider ${
                      isDarkMode ? "text-indigo-400" : "text-indigo-500"
                    }`}>Total Consumido</div>
                    <div className="text-lg font-bold mt-0.5">{formatCOP(selectedClient.actualTotalSpent)}</div>
                  </div>
                </div>

                {/* Promotional & Warranty Eligibility Alert Banner */}
                {selectedClient.hasActiveWarranty ? (
                  <div className={`p-4 rounded-xl border flex items-start gap-3 transition ${
                    isDarkMode ? "bg-rose-950/60 border-rose-800 text-rose-200" : "bg-rose-50 border-rose-200 text-rose-900"
                  }`}>
                    <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                    <div className="space-y-1 text-xs">
                      <div className="font-bold flex items-center gap-2">
                        <span>🔴 Cliente con Garantía Activa en Proceso</span>
                        <span className={`text-[10px] px-2 py-0.2 rounded-full font-extrabold border ${
                          isDarkMode ? "bg-rose-900 text-rose-200 border-rose-700" : "bg-rose-100 text-rose-800 border-rose-200"
                        }`}>
                          ⚠️ NO enviar promociones aún
                        </span>
                      </div>
                      <p className={`text-[11px] leading-relaxed ${isDarkMode ? "text-rose-300" : "text-rose-700"}`}>
                        Este cliente tiene un reclamo de reposición activo en el cronómetro de 48h. Se recomienda esperar a que el proveedor resuelva la garantía antes de enviarle promociones u ofertas de recompra.
                      </p>
                      {selectedClient.activeWarranties.length > 0 && (
                        <div className="pt-1 flex flex-wrap gap-1.5">
                          {selectedClient.activeWarranties.map((w) => (
                            <span key={w.id} className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded border ${
                              isDarkMode ? "bg-rose-900/60 border-rose-700 text-rose-200" : "bg-white border-rose-300 text-rose-800"
                            }`}>
                              ID Proveedor: {w.providerOrderId} ({w.serviceName})
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ) : selectedClient.isRecentPurchase ? (
                  <div className={`p-3.5 rounded-xl border flex items-start gap-3 transition ${
                    isDarkMode ? "bg-sky-950/40 border-sky-800 text-sky-200" : "bg-sky-50 border-sky-200 text-sky-900"
                  }`}>
                    <Clock className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5 text-xs">
                      <div className="font-bold flex items-center gap-2 flex-wrap">
                        <span>🔵 Compra Reciente (Hace {selectedClient.daysSinceLastPurchase} {selectedClient.daysSinceLastPurchase === 1 ? "día" : "días"})</span>
                        <span className={`text-[10px] px-2 py-0.2 rounded-full font-bold border ${
                          isDarkMode ? "bg-sky-900/80 text-sky-200 border-sky-700" : "bg-sky-100 text-sky-800 border-sky-200"
                        }`}>
                          ⏳ En período de servicio / Esperar
                        </span>
                      </div>
                      <p className={`text-[11px] ${isDarkMode ? "text-sky-300" : "text-sky-700"}`}>
                        Este cliente compró recientemente. Se sugiere esperar a que transcurran mínimo 10 días desde su compra para ofrecerle promociones de recompra y no saturarlo.
                      </p>
                    </div>
                  </div>
                ) : selectedClient.totalWarrantiesCount > 0 ? (
                  <div className={`p-3.5 rounded-xl border flex items-start gap-3 transition ${
                    isDarkMode ? "bg-amber-950/40 border-amber-800 text-amber-200" : "bg-amber-50 border-amber-200 text-amber-900"
                  }`}>
                    <Clock className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div className="space-y-0.5 text-xs">
                      <div className="font-bold flex items-center gap-2 flex-wrap">
                        <span>🟡 Apto para Promos ({selectedClient.resolvedWarranties.length} Garantía{selectedClient.resolvedWarranties.length !== 1 ? "s" : ""} Resuelta{selectedClient.resolvedWarranties.length !== 1 ? "s" : ""})</span>
                        <span className={`text-[10px] px-2 py-0.2 rounded-full font-bold border ${
                          isDarkMode ? "bg-emerald-900/80 text-emerald-200 border-emerald-700" : "bg-emerald-100 text-emerald-800 border-emerald-200"
                        }`}>
                          🟢 Cumple {selectedClient.daysSinceLastPurchase} días
                        </span>
                      </div>
                      <p className={`text-[11px] ${isDarkMode ? "text-amber-300" : "text-amber-700"}`}>
                        Todas sus garantías previas fueron resueltas y superó los 10 días desde su compra. Es seguro y oportuno enviarle ofertas de recompra.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className={`p-3 rounded-xl border flex items-center gap-2.5 transition ${
                    isDarkMode ? "bg-emerald-950/30 border-emerald-800/80 text-emerald-200" : "bg-emerald-50 border-emerald-200 text-emerald-900"
                  }`}>
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <div className="text-xs">
                      <strong className="text-emerald-500 font-bold">🟢 Cliente 100% Óptimo para Recompra (Compró hace {selectedClient.daysSinceLastPurchase >= 0 ? `${selectedClient.daysSinceLastPurchase} días` : 'más de 10 días'}):</strong>
                      <span className={`ml-1 text-[11px] ${isDarkMode ? "text-emerald-300" : "text-emerald-800"}`}>
                        Cumple con el tiempo ideal (≥10 días) y no tiene reclamos de garantía. Candidato prioritario para campañas y ofertas de recompra.
                      </span>
                    </div>
                  </div>
                )}

                <div className={`grid grid-cols-2 sm:grid-cols-3 gap-y-4 gap-x-6 border-t pt-5 text-xs ${
                  isDarkMode ? "border-slate-800" : "border-gray-100"
                }`}>
                  <div>
                    <span className={isDarkMode ? "text-slate-400 block mb-0.5" : "text-gray-400 block mb-0.5"}>Total de Pedidos:</span>
                    <strong className={`font-semibold ${isDarkMode ? "text-white" : "text-gray-800"}`}>{selectedClient.actualPurchaseCount} órdenes</strong>
                  </div>
                  <div>
                    <span className={isDarkMode ? "text-slate-400 block mb-0.5" : "text-gray-400 block mb-0.5"}>Total Gastado:</span>
                    <strong className="text-emerald-500 font-bold">{formatCOP(selectedClient.actualTotalSpent)}</strong>
                  </div>
                  <div>
                    <span className={isDarkMode ? "text-slate-400 block mb-0.5" : "text-gray-400 block mb-0.5"}>Ganancia Generada:</span>
                    <strong className={`font-bold ${isDarkMode ? "text-indigo-400" : "text-indigo-700"}`}>{formatCOP(selectedClient.actualProfitGenerated)}</strong>
                  </div>
                  <div>
                    <span className={isDarkMode ? "text-slate-400 block mb-0.5" : "text-gray-400 block mb-0.5"}>Primer Pedido:</span>
                    <strong className={`font-mono font-medium ${isDarkMode ? "text-slate-200" : "text-gray-800"}`}>{formatDateSimple(selectedClient.actualFirstPurchaseDate)}</strong>
                  </div>
                  <div>
                    <span className={isDarkMode ? "text-slate-400 block mb-0.5" : "text-gray-400 block mb-0.5"}>Última Compra:</span>
                    <strong className={`font-mono font-medium ${isDarkMode ? "text-slate-200" : "text-gray-800"}`}>{formatDateSimple(selectedClient.actualLastPurchaseDate)}</strong>
                  </div>
                  <div>
                    <span className={isDarkMode ? "text-slate-400 block mb-0.5" : "text-gray-400 block mb-0.5"}>Promedio de Compra:</span>
                    <strong className={`font-semibold ${isDarkMode ? "text-indigo-400" : "text-indigo-600"}`}>{formatCOP(selectedClient.actualAveragePurchase)}</strong>
                  </div>
                  <div className={`col-span-2 sm:col-span-3 border-t pt-3 flex justify-between items-center text-[11px] ${
                    isDarkMode ? "border-slate-800" : "border-gray-50"
                  }`}>
                    <span className={isDarkMode ? "text-slate-400" : "text-gray-400"}>Total de servicios adquiridos:</span>
                    <span className={`font-bold px-2 py-0.5 rounded-md border ${
                      isDarkMode
                        ? "text-slate-200 bg-slate-800 border-slate-700"
                        : "text-gray-800 bg-gray-50 border-gray-100"
                    }`}>
                      {selectedClient.actualNumServicesAcquired} {selectedClient.actualNumServicesAcquired === 1 ? "servicio" : "servicios"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Client Receipts History List */}
              <div className={`rounded-xl border p-6 shadow-[0_1px_3px_rgba(0,0,0,0.05)] space-y-4 ${
                isDarkMode ? "bg-slate-900/95 border-slate-800 text-slate-100" : "bg-white border-gray-200 text-gray-900"
              }`}>
                <h4 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 border-b pb-3 ${
                  isDarkMode ? "text-slate-400 border-slate-800" : "text-gray-400 border-gray-100"
                }`}>
                  <FileText className="w-4 h-4 text-indigo-500" />
                  Historial de Compras de {selectedClient.name}
                </h4>

                {clientReceipts.length === 0 ? (
                  <p className={`text-xs italic py-6 text-center ${isDarkMode ? "text-slate-500" : "text-gray-400"}`}>Cargando compras...</p>
                ) : (
                  <div className={`divide-y ${isDarkMode ? "divide-slate-800" : "divide-gray-100"}`}>
                    {clientReceipts.map((receipt) => (
                      <div key={receipt.id} className={`flex justify-between items-center py-3.5 transition ${
                        isDarkMode ? "hover:bg-slate-850/40" : "hover:bg-gray-50/20"
                      }`}>
                        <div className="space-y-1">
                          <div className={`text-xs font-bold flex items-center gap-2 ${isDarkMode ? "text-white" : "text-gray-900"}`}>
                            <span>Comprobante #{receipt.consecutive}</span>
                            {getNormalizedStatus(receipt.status) === "garantia_en_proceso" && (
                              <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded border ${
                                isDarkMode ? "bg-rose-950 text-rose-300 border-rose-800" : "bg-rose-50 text-rose-700 border-rose-200"
                              }`}>
                                En Garantía
                              </span>
                            )}
                          </div>
                          <div className={`text-[10px] font-mono flex items-center gap-1 flex-wrap ${
                            isDarkMode ? "text-slate-400" : "text-gray-400"
                          }`}>
                            <Calendar className="w-3 h-3" />
                            {formatDateSimple(receipt.date)}
                            <span className={isDarkMode ? "text-slate-600" : "text-gray-200"}>|</span>
                            <span>{(receipt.services || []).length} {(receipt.services || []).length === 1 ? "servicio" : "servicios"}</span>
                            <span className={isDarkMode ? "text-slate-600" : "text-gray-200"}>|</span>
                            {(() => {
                              const wRes = resolveReceiptWarranty(receipt, 30);
                              if (wRes.isNoWarranty) {
                                return (
                                  <span className={isDarkMode ? "text-slate-500 font-medium" : "text-gray-400 font-medium"}>
                                    🚫 Sin garantía
                                  </span>
                                );
                              }
                              return (
                                <span className="text-emerald-500 font-semibold">
                                  🛡️ {wRes.warrantyText}
                                </span>
                              );
                            })()}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end">
                          <span className={`text-xs font-bold mr-1 ${isDarkMode ? "text-indigo-400" : "text-indigo-600"}`}>
                            {formatCOP(receipt.totalCharged)}
                          </span>
                          {onRepeatOrder && (
                            <button
                              id={`btn-repeat-client-receipt-${receipt.consecutive}`}
                              type="button"
                              onClick={() => onRepeatOrder(receipt, selectedClient)}
                              className={`inline-flex items-center gap-1 text-xs font-bold border transition px-2.5 py-1.5 rounded-lg shadow-2xs cursor-pointer ${
                                isDarkMode
                                  ? "bg-emerald-950/70 border-emerald-700/80 text-emerald-300 hover:bg-emerald-900"
                                  : "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
                              }`}
                              title="Repetir este pedido en 1 clic (carga cliente y servicios en Emitir)"
                            >
                              <Zap className="w-3 h-3 text-emerald-500" />
                              <span>Repetir</span>
                            </button>
                          )}
                          <button
                            id={`btn-view-client-receipt-${receipt.consecutive}`}
                            onClick={() => onSelectReceipt(receipt, false)}
                            className={`text-xs font-semibold border transition px-2.5 py-1.5 rounded-lg shadow-2xs cursor-pointer ${
                              isDarkMode
                                ? "bg-slate-800 border-indigo-500/50 text-indigo-300 hover:bg-slate-750"
                                : "bg-white border-indigo-200 text-indigo-700 hover:bg-indigo-50 hover:text-indigo-900"
                            }`}
                            title="Ver Comprobante"
                          >
                            Ver
                          </button>
                          <button
                            id={`btn-edit-client-receipt-${receipt.consecutive}`}
                            onClick={() => onSelectReceipt(receipt, true)}
                            className={`inline-flex items-center gap-1 text-xs font-semibold border transition px-2.5 py-1.5 rounded-lg shadow-2xs cursor-pointer ${
                              isDarkMode
                                ? "bg-indigo-950/80 border-indigo-700 text-indigo-200 hover:bg-indigo-900"
                                : "bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100"
                            }`}
                            title="Editar Comprobante o Cambiar Precios"
                          >
                            <Edit3 className="w-3 h-3 text-indigo-500" />
                            <span>Editar</span>
                          </button>
                          <button
                            id={`btn-separate-client-receipt-${receipt.consecutive}`}
                            onClick={() => {
                              setReceiptToSeparate(receipt);
                              setSeparateNewName(receipt.clientName || selectedClient.name);
                              setSeparateNewPhone(receipt.clientPhone || selectedClient.phone);
                              setShowSeparateModal(true);
                            }}
                            className={`inline-flex items-center gap-1 text-xs font-semibold border transition px-2.5 py-1.5 rounded-lg shadow-2xs cursor-pointer ${
                              isDarkMode
                                ? "bg-amber-950/60 border-amber-800 text-amber-300 hover:bg-amber-900"
                                : "bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100"
                            }`}
                            title="Separar este pedido a un nuevo cliente independiente (corrige cruce de clientes)"
                          >
                            <Split className="w-3 h-3 text-amber-500" />
                            <span>Separar</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className={`rounded-xl border p-12 text-center h-full flex flex-col justify-center items-center shadow-[0_1px_3px_rgba(0,0,0,0.05)] ${
              isDarkMode ? "bg-slate-900/95 border-slate-800" : "bg-white border-gray-200"
            }`}>
              <User className={`w-12 h-12 mb-3 ${isDarkMode ? "text-slate-700" : "text-indigo-200"}`} />
              <h3 className={`text-sm font-bold ${isDarkMode ? "text-slate-200" : "text-gray-700"}`}>Seleccione un Cliente</h3>
              <p className={`text-xs max-w-sm mt-1 leading-relaxed ${isDarkMode ? "text-slate-500" : "text-gray-400"}`}>
                Seleccione un cliente del listado de la izquierda para ver su historial completo de compras, estado de garantías y promociones.
              </p>
            </div>
          )}
        </div>
      </div>

      {showRepurchaseModal && selectedClient && (
        <RepurchaseModal
          initialClient={selectedClient}
          onClose={() => setShowRepurchaseModal(false)}
        />
      )}

      {/* Modal: Separar Comprobante a Nuevo Cliente Independiente */}
      {showSeparateModal && receiptToSeparate && selectedClient && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className={`w-full max-w-md rounded-2xl border shadow-2xl p-6 space-y-4 animate-fade-in ${
            isDarkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-gray-200 text-gray-900"
          }`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-amber-500/10 text-amber-500">
                  <Split className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">Separar a Nuevo Cliente</h3>
                  <p className={`text-[11px] ${isDarkMode ? "text-slate-400" : "text-gray-500"}`}>
                    Pedido #{receiptToSeparate.consecutive}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowSeparateModal(false);
                  setReceiptToSeparate(null);
                }}
                className="p-1 rounded-lg hover:bg-slate-800/20 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className={`p-3 rounded-xl border text-xs space-y-1.5 ${
              isDarkMode ? "bg-amber-950/30 border-amber-800/60 text-amber-200" : "bg-amber-50/80 border-amber-200 text-amber-900"
            }`}>
              <p className="font-semibold">
                Este pedido se desvinculará de <strong>{selectedClient.name}</strong>.
              </p>
              <p className="text-[11px] opacity-90 leading-relaxed">
                Se creará un nuevo cliente independiente con su propio código de WhatsApp, historial y estadísticas. Las garantías no se mezclarán.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className={`block text-[11px] font-semibold uppercase ${
                  isDarkMode ? "text-slate-400" : "text-gray-600"
                }`}>
                  Nombre del Nuevo Cliente
                </label>
                <input
                  type="text"
                  value={separateNewName}
                  onChange={(e) => setSeparateNewName(e.target.value)}
                  placeholder="Ej. Luis (Tarjeta) o Nombre Real"
                  className={`mt-1 block w-full px-3 py-2 border rounded-lg text-sm ${
                    isDarkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-gray-200 text-gray-900"
                  }`}
                />
              </div>

              <div>
                <label className={`block text-[11px] font-semibold uppercase ${
                  isDarkMode ? "text-slate-400" : "text-gray-600"
                }`}>
                  Teléfono / Contacto
                </label>
                <input
                  type="text"
                  value={separateNewPhone}
                  onChange={(e) => setSeparateNewPhone(e.target.value)}
                  placeholder="Ej. 573208354198"
                  className={`mt-1 block w-full px-3 py-2 border rounded-lg text-sm ${
                    isDarkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-gray-200 text-gray-900"
                  }`}
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                disabled={isSeparating}
                onClick={() => {
                  setShowSeparateModal(false);
                  setReceiptToSeparate(null);
                }}
                className={`px-4 py-2 text-xs font-semibold rounded-xl border cursor-pointer ${
                  isDarkMode ? "bg-slate-800 border-slate-700 text-slate-300" : "bg-white border-gray-200 text-gray-700 hover:bg-gray-50"
                }`}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isSeparating || !separateNewName.trim()}
                onClick={async () => {
                  if (!receiptToSeparate || !selectedClient) return;
                  setIsSeparating(true);
                  try {
                    const newClientId = await separateReceiptToNewClient(
                      receiptToSeparate.id,
                      selectedClient.id,
                      separateNewName.trim(),
                      separateNewPhone.trim()
                    );
                    setShowSeparateModal(false);
                    setReceiptToSeparate(null);
                    setSelectedClientId(newClientId);
                    setUserNotification({
                      type: "success",
                      message: `¡Pedido #${receiptToSeparate.consecutive} separado exitosamente a ${separateNewName.trim()}!`
                    });
                  } catch (err: any) {
                    console.error("Error separating receipt:", err);
                    setUserNotification({
                      type: "error",
                      message: err?.message || "No se pudo separar el pedido. Intente nuevamente."
                    });
                  } finally {
                    setIsSeparating(false);
                  }
                }}
                className="px-4 py-2 text-xs font-extrabold rounded-xl bg-amber-600 hover:bg-amber-500 text-white transition active:scale-95 cursor-pointer shadow-sm disabled:opacity-50"
              >
                {isSeparating ? "Separando..." : "Confirmar Separación"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Editar Perfil de Cliente */}
      {showEditClientModal && selectedClient && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className={`w-full max-w-md rounded-2xl border shadow-2xl p-6 space-y-4 animate-fade-in ${
            isDarkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-gray-200 text-gray-900"
          }`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-500">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">Editar Perfil de Cliente</h3>
                  <p className={`text-[11px] ${isDarkMode ? "text-slate-400" : "text-gray-500"}`}>
                    ID: {selectedClient.computedCode}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowEditClientModal(false)}
                className="p-1 rounded-lg hover:bg-slate-800/20 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className={`block text-[11px] font-semibold uppercase ${
                  isDarkMode ? "text-slate-400" : "text-gray-600"
                }`}>
                  Nombre Completo
                </label>
                <input
                  type="text"
                  value={editClientName}
                  onChange={(e) => setEditClientName(e.target.value)}
                  placeholder="Nombre del cliente"
                  className={`mt-1 block w-full px-3 py-2 border rounded-lg text-sm ${
                    isDarkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-gray-200 text-gray-900"
                  }`}
                />
              </div>

              <div>
                <label className={`block text-[11px] font-semibold uppercase ${
                  isDarkMode ? "text-slate-400" : "text-gray-600"
                }`}>
                  Teléfono / WhatsApp
                </label>
                <input
                  type="text"
                  value={editClientPhone}
                  onChange={(e) => setEditClientPhone(e.target.value)}
                  placeholder="Ej. 573208354198"
                  className={`mt-1 block w-full px-3 py-2 border rounded-lg text-sm ${
                    isDarkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-gray-200 text-gray-900"
                  }`}
                />
              </div>

              <div>
                <label className={`block text-[11px] font-semibold uppercase ${
                  isDarkMode ? "text-slate-400" : "text-gray-600"
                }`}>
                  Etiqueta del Cliente
                </label>
                <select
                  value={editClientTag || ""}
                  onChange={(e) => setEditClientTag((e.target.value as any) || undefined)}
                  className={`mt-1 block w-full px-3 py-2 border rounded-lg text-sm ${
                    isDarkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-gray-200 text-gray-900"
                  }`}
                >
                  <option value="">Automática por compras</option>
                  <option value="Nuevo">🌱 Nuevo (&le; $150.000)</option>
                  <option value="Frecuente">⭐ Frecuente (&gt; $150.000)</option>
                  <option value="VIP">💎 VIP (&gt; $300.000)</option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className={`block text-[11px] font-semibold uppercase ${
                    isDarkMode ? "text-slate-400" : "text-gray-600"
                  }`}>
                    Código / ID de Cliente (4 dígitos)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const existingCodes = clients
                        .filter((c) => c.id !== selectedClient.id && c.clientCode && c.clientCode.trim().padStart(4, "0") !== "0097")
                        .map((c) => parseInt(c.clientCode!, 10))
                        .filter((n) => !isNaN(n) && n > 0 && n !== 97);
                      const maxCode = existingCodes.length > 0 ? Math.max(...existingCodes) : 0;
                      let nextCode = maxCode + 1;
                      if (nextCode === 97) nextCode = 98;
                      setEditClientCode(String(nextCode).padStart(4, "0"));
                    }}
                    className="text-[10px] text-indigo-600 dark:text-indigo-400 hover:underline font-bold cursor-pointer"
                  >
                    Asignar siguiente ID consecutivo
                  </button>
                </div>
                <input
                  type="text"
                  maxLength={4}
                  value={editClientCode}
                  onChange={(e) => setEditClientCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="Ej. 0083"
                  className={`mt-1 block w-full px-3 py-2 border rounded-lg text-sm font-mono font-bold ${
                    isDarkMode ? "bg-slate-800 border-slate-700 text-indigo-300" : "bg-white border-gray-200 text-indigo-700"
                  }`}
                />
                <p className={`text-[10px] mt-1 ${isDarkMode ? "text-slate-400" : "text-gray-500"}`}>
                  Identificador único del cliente para WhatsApp y seguimiento.
                </p>
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                disabled={isUpdatingClient}
                onClick={() => setShowEditClientModal(false)}
                className={`px-4 py-2 text-xs font-semibold rounded-xl border cursor-pointer ${
                  isDarkMode ? "bg-slate-800 border-slate-700 text-slate-300" : "bg-white border-gray-200 text-gray-700 hover:bg-gray-50"
                }`}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isUpdatingClient || !editClientName.trim()}
                onClick={async () => {
                  if (!selectedClient) return;
                  setIsUpdatingClient(true);
                  try {
                    await updateClient(selectedClient.id, {
                      name: editClientName.trim(),
                      phone: editClientPhone.trim(),
                      tag: editClientTag
                    });

                    // If client code was modified, reassign it with collision check
                    if (editClientCode.trim()) {
                      const cleanCode = editClientCode.trim().padStart(4, "0");
                      if (cleanCode !== selectedClient.computedCode) {
                        await reassignClientCode(selectedClient.id, cleanCode);
                      }
                    }

                    setShowEditClientModal(false);
                    setUserNotification({
                      type: "success",
                      message: `Datos del cliente y ID #${editClientCode.trim().padStart(4, "0") || selectedClient.computedCode} actualizados correctamente.`
                    });
                  } catch (err: any) {
                    console.error("Error updating client:", err);
                    setUserNotification({
                      type: "error",
                      message: err?.message || "No se pudo actualizar el cliente."
                    });
                  } finally {
                    setIsUpdatingClient(false);
                  }
                }}
                className="px-4 py-2 text-xs font-extrabold rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition active:scale-95 cursor-pointer shadow-sm disabled:opacity-50"
              >
                {isUpdatingClient ? "Guardando..." : "Guardar Cambios"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
