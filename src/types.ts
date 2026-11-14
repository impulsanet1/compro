/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface BusinessConfig {
  businessName: string;
  logoUrl: string;
  whatsapp: string;
  warrantyDays: number;
  customTrackingUrl?: string;
  facebookSeeded?: boolean;
  costsUpdated2026?: boolean;
  costsUpdatedFinal2026?: boolean;
  enableLiveInstagramTracking?: boolean;
}

export interface ProviderCredentialsConfig {
  providerApiUrl: string;
  providerApiKey: string;
  rapidApiKey?: string;
  updatedAt?: string;
  migratedAt?: string;
}

export interface TrmState {
  valor: number | null;
  fecha: string | null;
  loading: boolean;
  error: string | null;
}

export interface SocialNetwork {
  id: string; // e.g., 'instagram'
  name: string; // e.g., 'Instagram'
  icon: string; // lucide icon name
}

export interface ServiceQuantity {
  id: string; // Unique ID for quantity config
  quantity: number; // e.g., 1000
  providerCost: number;
  suggestedPrice: number;
  active: boolean;
}

export interface ServiceComboItem {
  socialNetworkId: string;
  serviceId: string;
  quantity: number;
  // Optional custom price allocated for this line (if not set, distributed proportionally)
  allocatedPrice?: number;
}

export interface ServiceCombo {
  id: string;
  name: string; // e.g. "Combo TikTok (2.000 Likes + 5.000 Vistas)"
  description?: string;
  socialNetworkId?: string; // e.g. "tiktok", "instagram", "facebook", "general"
  comboPrice: number; // e.g. 18000 COP
  items: ServiceComboItem[];
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Service {
  id: string;
  socialNetworkId: string;
  name: string; // e.g., 'Seguidores', 'Likes'
  providerServiceId?: string; // ID del servicio en MazSocialMarket para crear órdenes con action=add
  providerCostPer1000?: number; // Base provider cost per 1,000 units (COP)
  providerCostUSDPer1000?: number; // Base provider cost per 1,000 units (USD)
  suggestedPricePer1000?: number; // Base suggested selling price per 1,000 units (COP)
  customPresets?: number[]; // Quick preset quantities e.g. [1000, 2000, 5000, 10000]
  quantities?: ServiceQuantity[]; // Optional array for backward compatibility
}

export interface ProviderCatalogServiceItem {
  service: string;
  name: string;
  type: string;
  category: string;
  rate: number;
  min: number;
  max: number;
  refill?: boolean;
  cancel?: boolean;
}

export interface ReceiptItem {
  id: string; // Unique item ID
  socialNetworkId: string;
  socialNetworkName: string;
  serviceId: string;
  serviceName: string;
  quantity: number;
  suggestedPrice: number;
  chargedPrice: number;
  providerCostAtPurchase: number; // Snapshot of the provider cost in COP
  providerCostUSD?: number | null; // Snapshot of the provider cost in USD
  providerCostCOP?: number | null; // Snapshot of provider cost in COP at purchase time
  trmUsed?: number | null; // Historical TRM used for this item calculation
  trmDate?: string | null; // Date of the TRM used
  orderId: string; // ID del pedido
  orderIds?: string[]; // IDs multiples del pedido para soportar 2 o mas IDs
  serviceCode?: string; // Optional code for service classification (e.g. TDIG)
  customCategory?: string; // Optional category (e.g. Tarjeta Digital, Redes)
  isResent?: boolean; // Indica si este servicio específico fue reenviado
  previousOrderId?: string; // ID previo del proveedor antes de reenviar
  resendDate?: string; // Fecha en la que se reenvió
  resendNote?: string; // Aclaratoria o motivo visible de reenvío
  targetAccount?: string; // Cuenta de Instagram o URL del cliente (ej. @tienda o https://instagram.com/tienda)
  startCount?: number | null; // Conteo inicial verificado al momento del pedido
  currentCount?: number | null; // Conteo más reciente verificado en vivo
  remains?: number | null; // Cantidad restante reportada por proveedor
  delivered?: number | null; // Cantidad entregada calculada
  mappedStatus?: ReceiptStatus; // Estado sincronizado del ítem
  rawStatus?: string; // Estado textual reportado por el proveedor
  lastSyncedAt?: string; // Última fecha ISO de sincronización del ítem
}

export interface Receipt {
  id: string; // Firestore document ID
  clientId?: string; // Optional linked client document ID
  consecutive: number; // Consecutive order number
  clientName: string;
  clientPhone: string;
  date: string; // ISO string format
  services: ReceiptItem[];
  subtotal: number;
  totalCharged: number;
  totalProviderCost: number;
  totalProfit: number;
  trmUsed?: number | null; // Historical TRM at purchase
  trmDate?: string | null; // Date of TRM at purchase
  totalProviderCostUSD?: number | null;
  warranty: string; // e.g., "30 días"
  thankYouMessage: string;
  status?: ReceiptStatus | "en_curso" | "pendiente" | "finalizado" | "garantia_solicitada" | "garantia_finalizada";
  internalNotes?: string;
  targetAccount?: string; // Cuenta o enlace principal del cliente para seguimiento
  initialFollowers?: number | null; // Conteo de seguidores inicial del cliente
  currentFollowers?: number | null; // Conteo actual detectado en vivo
}

export interface Client {
  id: string; // Normalized name + phone
  clientCode?: string; // Unique 4-digit ID, e.g. "0001", "0002"
  name: string;
  phone: string;
  purchaseCount: number;
  totalSpent: number;
  lastPurchaseDate: string;
  receiptIds: string[];
  tag?: string; // e.g. "VIP", "Frecuente", "Nuevo"
  createdAt?: string; // Registration date
}

/**
 * Returns automatic client tier tag based on cumulative spending:
 * - > 300,000 COP => "VIP"
 * - > 150,000 COP => "Frecuente"
 * - Otherwise => "Nuevo"
 */
export function getClientTagForSpending(totalSpent: number = 0): "VIP" | "Frecuente" | "Nuevo" {
  if (totalSpent > 300000) return "VIP";
  if (totalSpent > 150000) return "Frecuente";
  return "Nuevo";
}

export function getClientCode(client: Partial<Client> | null | undefined, fallbackIndex: number = 0): string {
  const code = String(client?.clientCode || "").trim();
  if (code) {
    return code.padStart(4, "0");
  }
  return String(fallbackIndex + 1).padStart(4, "0");
}

export type ReceiptStatus =
  | "procesando"
  | "en_proceso"
  | "parcial"
  | "garantia_en_proceso"
  | "completado"
  | "cancelado";

export function getNormalizedStatus(status?: string): ReceiptStatus {
  if (!status) return "en_proceso";
  const s = String(status).trim().toLowerCase();
  if (s === "parcial" || s === "partial") return "parcial";
  if (s === "procesando" || s === "processing" || s === "pendiente" || s === "pending") return "procesando";
  if (s === "completado" || s === "completed" || s === "finalizado" || s === "garantia_finalizada") return "completado";
  if (s === "garantia_en_proceso" || s === "garantia" || s === "garantia_solicitada") return "garantia_en_proceso";
  if (s === "cancelado" || s === "canceled" || s === "cancelled") return "cancelado";
  if (s === "en_proceso" || s === "en curso" || s === "en_curso" || s === "in progress" || s === "in_progress" || s === "inprogress") return "en_proceso";
  return "en_proceso";
}

export function formatProviderStatus(rawStatus?: string): string {
  if (!rawStatus) return "En curso";
  const s = String(rawStatus).toLowerCase().trim();
  if (s === "partial" || s === "parcial") {
    return "Parcial";
  }
  if (s === "processing" || s === "procesando") {
    return "Procesando";
  }
  if (s === "pending" || s === "pendiente") {
    return "Procesando";
  }
  if (
    s === "in progress" ||
    s === "in_progress" ||
    s === "inprogress" ||
    s === "en proceso" ||
    s === "en curso" ||
    s === "en_proceso"
  ) {
    return "En curso";
  }
  if (s.includes("complet") || s === "completed" || s === "completado") {
    return "Completado";
  }
  if (s.includes("cancel") || s === "canceled" || s === "cancelled" || s === "cancelado") {
    return "Cancelado";
  }
  return rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1);
}

/**
 * Extracts all valid order IDs from a receipt item, maintaining 100% synchronization
 * between single and multiple order IDs and prioritizing user input.
 */
export function getItemOrderIds(item?: Partial<ReceiptItem> | null): string[] {
  if (!item) return [];

  const rawOrderId = String(item.orderId || "").trim();
  const rawOrderIds = (item.orderIds || []).map((id) => String(id || "").trim()).filter(Boolean);
  const prevIds = String(item.previousOrderId || "")
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (rawOrderId) {
    const splitFromOrderId = rawOrderId.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
    const realFromOrderId = splitFromOrderId.filter((id) => !/^PED-\d+$/i.test(id));

    // When orderId has real provider ID(s), those are the active IDs (never mix in old replaced IDs from orderIds)
    if (realFromOrderId.length > 0) {
      return realFromOrderId;
    }

    if (rawOrderIds.length === 0) {
      return splitFromOrderId;
    }

    const realFromOrderIds = rawOrderIds.filter(
      (id) => !/^PED-\d+$/i.test(id) && !prevIds.includes(id)
    );
    if (realFromOrderIds.length > 0) {
      return realFromOrderIds;
    }

    return splitFromOrderId;
  }

  if (rawOrderIds.length > 0) {
    const filtered = rawOrderIds.filter((id) => !prevIds.includes(id));
    return filtered.length > 0 ? filtered : rawOrderIds;
  }

  return [];
}

/**
 * Returns a human-friendly string of all order IDs for an item.
 */
export function getItemOrderIdDisplay(item?: Partial<ReceiptItem> | null): string {
  return getItemOrderIds(item).join(", ");
}

export function getPhoneDigits(phone?: string | null): string {
  if (!phone) return "";
  return phone.replace(/\D/g, "");
}

export function matchPhones(phoneA?: string | null, phoneB?: string | null): boolean {
  if (!phoneA || !phoneB) return false;
  const digitsA = getPhoneDigits(phoneA);
  const digitsB = getPhoneDigits(phoneB);

  if (digitsA.length < 7 || digitsB.length < 7) return false;
  if (digitsA === digitsB) return true;

  // Compare standard 10-digit national number suffix
  const last10A = digitsA.length >= 10 ? digitsA.slice(-10) : digitsA;
  const last10B = digitsB.length >= 10 ? digitsB.slice(-10) : digitsB;
  if (last10A.length === 10 && last10B.length === 10 && last10A === last10B) return true;

  // In case one has country code (e.g. 57300... vs 300...)
  if (digitsA.length >= 10 && digitsB.length >= 10) {
    if (digitsA.endsWith(digitsB) || digitsB.endsWith(digitsA)) return true;
  }

  return false;
}

export type ContactType = "phone" | "handle" | "none";

export interface NormalizedContact {
  type: ContactType;
  key: string;
  raw: string;
  display: string;
}

/**
 * Normalizes contact string to distinguish between phone numbers, social media handles (e.g. @luisgimont), and empty contacts.
 */
export function normalizeContact(contact?: string | null): NormalizedContact {
  if (!contact) {
    return { type: "none", key: "no-contact", raw: "", display: "" };
  }
  const raw = String(contact).trim();
  const lower = raw.toLowerCase();
  if (
    !raw ||
    lower === "n/a" ||
    lower === "ninguno" ||
    lower === "ninguna" ||
    lower === "no-phone" ||
    lower === "no-contact"
  ) {
    return { type: "none", key: "no-contact", raw, display: "" };
  }

  // 1. Social handle: starts with @ or contains letters (e.g. @luisgimont, @LuisVillotaMejia, @BototaPickup)
  if (raw.startsWith("@") || /[a-zA-Z]/.test(raw)) {
    const handleClean = lower.replace(/^@+/, "").replace(/[^a-z0-9_.-]/g, "");
    if (handleClean) {
      return {
        type: "handle",
        key: `handle:${handleClean}`,
        raw,
        display: `@${handleClean}`,
      };
    }
  }

  // 2. Telephone number: extract digits
  const digits = raw.replace(/\D/g, "");
  if (digits.length >= 7) {
    const last10 = digits.length >= 10 ? digits.slice(-10) : digits;
    return {
      type: "phone",
      key: `phone:${last10}`,
      raw,
      display: raw,
    };
  }

  if (digits.length > 0) {
    return {
      type: "phone",
      key: `phone:${digits}`,
      raw,
      display: raw,
    };
  }

  return { type: "none", key: "no-contact", raw, display: "" };
}

/**
 * Checks if two contact strings refer to the exact same channel/identity.
 */
export function matchContacts(contactA?: string | null, contactB?: string | null): boolean {
  if (!contactA || !contactB) return false;
  const normA = normalizeContact(contactA);
  const normB = normalizeContact(contactB);

  if (normA.type === "none" || normB.type === "none") return false;
  if (normA.type !== normB.type) return false;

  if (normA.type === "handle") {
    return normA.key === normB.key;
  }

  if (normA.type === "phone") {
    return matchPhones(contactA, contactB);
  }

  return false;
}

/**
 * Generates a stable, unique client ID from client name and contact info (phone or social handle).
 * If contact is missing or forceUnique is set, attaches timestamp and unique random component to avoid collisions.
 */
export function generateClientId(name: string, contact?: string | null, forceUnique = false): string {
  const cleanName = (name || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "-").replace(/-+/g, "-") || "cliente";
  const norm = normalizeContact(contact);
  const contactPart = norm.key.replace(":", "-");
  if (forceUnique || norm.type === "none") {
    const randomSuffix = Math.random().toString(36).substring(2, 6);
    return `${cleanName}-${contactPart}-${Date.now().toString(36)}-${randomSuffix}`;
  }
  return `${cleanName}-${contactPart}`;
}

/**
 * Checks if a receipt strictly belongs to a given client:
 * 0. If receipt has explicit clientId: MUST match client.id.
 * 1. If BOTH have contacts (phone or handle):
 *    - If both are handles (e.g. @luisgimont vs @LuisVillotaMejia): they match ONLY if identical handle.
 *    - If both are phones: match via matchPhones.
 *    - If one is handle and other is phone: DO NOT MATCH.
 * 2. If ONE has a contact and the other has none:
 *    - Match ONLY if client explicitly lists this receipt ID and contacts do not conflict.
 * 3. If NEITHER has contact:
 *    - Require full name match (at least 2 words, e.g. "Luis Gómez"). Never auto-merge single names like "Luis".
 */
export function isReceiptForClient(
  client: Partial<Client> | { name?: string; phone?: string; receiptIds?: string[]; id?: string; clientCode?: string } | null | undefined,
  receipt: Partial<Receipt> | null | undefined
): boolean {
  if (!client || !receipt) return false;

  // 0. Primary explicit check: If receipt has clientId matching client.id
  if (receipt.clientId && client.id && receipt.clientId === client.id) {
    return true;
  }

  // 0b. If client explicitly lists this receipt ID in its receiptIds array
  if (receipt.id && client.receiptIds && Array.isArray(client.receiptIds) && client.receiptIds.includes(receipt.id)) {
    return true;
  }

  // If receipt explicitly belongs to a different clientId (and wasn't in this client's receiptIds)
  if (receipt.clientId && client.id && receipt.clientId !== client.id) {
    return false;
  }

  const clientContact = normalizeContact(client.phone);
  const receiptContact = normalizeContact(receipt.clientPhone);

  const clientNameClean = (client.name || "").trim().toLowerCase().replace(/^@+/, "");
  const receiptNameClean = (receipt.clientName || "").trim().toLowerCase().replace(/^@+/, "");

  // 1. Both have contacts (handle or phone):
  if (clientContact.type !== "none" && receiptContact.type !== "none") {
    if (clientContact.type === receiptContact.type) {
      if (clientContact.type === "handle") {
        return clientContact.key === receiptContact.key;
      }
      if (clientContact.type === "phone") {
        const phoneMatches = matchPhones(client.phone, receipt.clientPhone);
        if (!phoneMatches) return false;

        // If phone matches, verify names do not completely conflict with distinct individuals
        // (prevents shared numbers or placeholder phones from cross-pollinating across different clients)
        if (clientNameClean && receiptNameClean && clientNameClean !== "cliente" && receiptNameClean !== "cliente") {
          const cWords = clientNameClean.split(/\s+/).filter((w) => w.length >= 3);
          const rWords = receiptNameClean.split(/\s+/).filter((w) => w.length >= 3);
          if (cWords.length > 0 && rWords.length > 0) {
            const hasCommonWord = cWords.some((cw) => rWords.some((rw) => cw === rw || cw.includes(rw) || rw.includes(cw)));
            if (!hasCommonWord) {
              return false;
            }
          }
        }
        return true;
      }
    }
    // Different contact types (e.g. handle vs phone) -> do not match unless targetAccount matches
    if (receipt.targetAccount) {
      const targetNorm = normalizeContact(receipt.targetAccount);
      if (targetNorm.type !== "none" && targetNorm.type === clientContact.type && targetNorm.key === clientContact.key) {
        return true;
      }
    }
    return false;
  }

  // 2. Neither has a contact (or one is missing): match by exact full name
  if (clientNameClean && receiptNameClean && clientNameClean === receiptNameClean && clientNameClean !== "cliente") {
    if (clientContact.type === "none" && receiptContact.type === "none") {
      return true;
    }
  }

  return false;
}

export interface ReceiptsClientIndex {
  clientToReceipts: Map<string, Receipt[]>;
  receiptToClient: Map<string, Client>;
}

/**
 * Builds a fast O(N + M) index mapping:
 * - clientId -> Receipt[]
 * - receiptId -> Client
 * This prevents O(N * M) nested loops across thousands of receipts and clients.
 */
export function buildReceiptsClientIndex(clients: Client[], receipts: Receipt[]): ReceiptsClientIndex {
  const receiptMap = new Map<string, Receipt>();
  receipts.forEach((r) => {
    if (r.id) receiptMap.set(r.id, r);
  });

  const clientMap = new Map<string, Client>();
  const clientToReceipts = new Map<string, Receipt[]>();
  const receiptToClient = new Map<string, Client>();
  const assignedReceiptIds = new Set<string>();

  clients.forEach((c) => {
    if (c.id) clientMap.set(c.id, c);
    clientToReceipts.set(c.id, []);
  });

  // 0. Primary explicit mapping: receipt.clientId when that client exists in clientMap
  receipts.forEach((r) => {
    if (r.clientId && clientMap.has(r.clientId)) {
      const c = clientMap.get(r.clientId)!;
      const cur = clientToReceipts.get(c.id) || [];
      cur.push(r);
      clientToReceipts.set(c.id, cur);
      receiptToClient.set(r.id, c);
      assignedReceiptIds.add(r.id);
    }
  });

  // 1. Direct lookup via client.receiptIds (honors explicit receiptIds on the client document)
  clients.forEach((c) => {
    if (c.receiptIds && Array.isArray(c.receiptIds)) {
      c.receiptIds.forEach((rId) => {
        if (assignedReceiptIds.has(rId)) return; // Strictly prevent duplicate receipt assignment to multiple clients
        const r = receiptMap.get(rId);
        if (r) {
          const cur = clientToReceipts.get(c.id) || [];
          cur.push(r);
          clientToReceipts.set(c.id, cur);
          receiptToClient.set(r.id, c);
          assignedReceiptIds.add(r.id);
        }
      });
    }
  });

  // 2. Map remaining unassigned receipts by verified contact or name in O(N + M)
  const remainingReceipts = receipts.filter((r) => !assignedReceiptIds.has(r.id));
  if (remainingReceipts.length > 0) {
    const handleMap = new Map<string, Client>();
    const phoneMap = new Map<string, Client>();
    const nameMap = new Map<string, Client>();

    clients.forEach((c) => {
      const norm = normalizeContact(c.phone);
      if (norm.type === "handle") handleMap.set(norm.key, c);
      else if (norm.type === "phone") phoneMap.set(norm.key, c);

      const cleanName = (c.name || "").trim().toLowerCase().replace(/^@+/, "");
      if (cleanName && cleanName !== "cliente") {
        if (!nameMap.has(cleanName)) nameMap.set(cleanName, c);
      }
    });

    remainingReceipts.forEach((r) => {
      let matchedClient: Client | undefined;
      const rNorm = normalizeContact(r.clientPhone);

      if (rNorm.type === "handle") {
        matchedClient = handleMap.get(rNorm.key);
      } else if (rNorm.type === "phone") {
        matchedClient = phoneMap.get(rNorm.key);
      }

      if (!matchedClient && r.targetAccount) {
        const tNorm = normalizeContact(r.targetAccount);
        if (tNorm.type === "handle") matchedClient = handleMap.get(tNorm.key);
      }

      if (!matchedClient) {
        const rCleanName = (r.clientName || "").trim().toLowerCase().replace(/^@+/, "");
        if (rCleanName && rCleanName !== "cliente" && nameMap.has(rCleanName)) {
          matchedClient = nameMap.get(rCleanName);
        }
      }

      if (matchedClient) {
        const cur = clientToReceipts.get(matchedClient.id) || [];
        cur.push(r);
        clientToReceipts.set(matchedClient.id, cur);
        receiptToClient.set(r.id, matchedClient);
        assignedReceiptIds.add(r.id);
      }
    });
  }

  return { clientToReceipts, receiptToClient };
}

/**
 * Determines if a service item is strictly a digital card / NFC service (which does not have warranty).
 */
export function isTarjetaDigitalService(item: { serviceName?: string; customCategory?: string; serviceCode?: string }): boolean {
  const name = (item.serviceName || "").toLowerCase();
  const cat = (item.customCategory || "").toLowerCase();
  const code = (item.serviceCode || "").toUpperCase();
  
  // Exclude ANY social media services
  const isSocial = name.includes("seguidor") || name.includes("like") || name.includes("vista") || 
                   name.includes("comentario") || name.includes("tiktok") || name.includes("instagram") || 
                   name.includes("facebook") || name.includes("youtube") || name.includes("reproducci") || 
                   name.includes("miembro") || name.includes("canal") || name.includes("grupo") ||
                   name.includes("guardado") || name.includes("compartid") || name.includes("voto");
  if (isSocial) return false;

  return name.includes("tarjeta") || name.includes("nfc") || code.startsWith("TDIG") || cat.includes("tarjeta");
}

/**
 * Centralized, authoritative warranty resolver for any receipt.
 * Ensures social media services (Seguidores, Likes, Vistas, Comentarios, etc.)
 * ALWAYS have the standard warranty (default 30 days), even if r.warranty was empty
 * or mistakenly marked as 'Sin garantía'.
 * Only orders exclusively composed of Digital Cards / NFC are treated as 'Sin garantía'.
 */
export function resolveReceiptWarranty(
  receipt: Partial<Receipt> | null | undefined,
  fallbackDays: number = 30
): {
  isNoWarranty: boolean;
  warrantyText: string;
  days: number;
} {
  if (!receipt) {
    return {
      isNoWarranty: false,
      warrantyText: `${fallbackDays} días`,
      days: fallbackDays,
    };
  }

  const services = receipt.services || [];
  const raw = (receipt.warranty || "").trim();
  const lower = raw.toLowerCase();

  // Check if order contains social media services (Seguidores, Likes, Vistas, Comentarios, etc.)
  const hasSocialServices = services.some((s) => {
    const name = (s.serviceName || "").toLowerCase();
    const cat = (s.customCategory || "").toLowerCase();
    return name.includes("seguidor") || name.includes("like") || name.includes("vista") || 
           name.includes("comentario") || name.includes("tiktok") || name.includes("instagram") || 
           name.includes("facebook") || name.includes("youtube") || name.includes("reproducci") ||
           name.includes("miembro") || name.includes("canal") || name.includes("grupo") ||
           name.includes("guardado") || name.includes("compartid") || name.includes("voto") ||
           cat.includes("redes") || cat.includes("social");
  });

  // Check if order consists solely of Tarjetas Digitales
  const isCardsOnly = services.length > 0 && services.every(isTarjetaDigitalService);

  // If order has social media services, it ALWAYS has warranty
  if (hasSocialServices) {
    if (!raw || lower.includes("sin garant") || lower.includes("no aplica") || lower === "ninguna" || lower === "0 d" || lower === "0 días") {
      return {
        isNoWarranty: false,
        warrantyText: `${fallbackDays} días`,
        days: fallbackDays,
      };
    }
    const daysMatch = raw.match(/\d+/);
    const parsedDays = daysMatch ? parseInt(daysMatch[0], 10) : fallbackDays;
    return {
      isNoWarranty: false,
      warrantyText: raw || `${fallbackDays} días`,
      days: parsedDays > 0 ? parsedDays : fallbackDays,
    };
  }

  // If order is purely cards
  if (isCardsOnly) {
    if (!raw || lower.includes("sin garant") || lower.includes("no aplica") || lower === "ninguna" || lower.includes("0 d")) {
      return {
        isNoWarranty: true,
        warrantyText: "Sin garantía",
        days: 0,
      };
    }
  }

  // If raw string explicitly indicates no warranty and has NO social media services
  if (lower.includes("sin garant") || lower.includes("no aplica") || lower === "ninguna" || lower === "0 d" || lower === "0 días") {
    return {
      isNoWarranty: true,
      warrantyText: "Sin garantía",
      days: 0,
    };
  }

  // Standard fallback with explicit days if present, or fallbackDays
  const daysMatch = raw.match(/\d+/);
  const parsedDays = daysMatch ? parseInt(daysMatch[0], 10) : fallbackDays;
  return {
    isNoWarranty: false,
    warrantyText: raw || `${fallbackDays} días`,
    days: parsedDays > 0 ? parsedDays : fallbackDays,
  };
}

/**
 * Checks if a warranty record belongs to a given client.
 * Strictly checks:
 * 1. Direct receiptId match in verified client receipts list.
 * 2. Direct receiptConsecutive match in verified client receipts list.
 * CRITICAL FIX: If warranty is explicitly tied to a receiptId or receiptConsecutive
 * that does NOT belong to this client, it returns FALSE immediately.
 * Never falls back to loose single-name matching!
 */
export function isWarrantyForClient(
  client: Partial<Client> | { name?: string; phone?: string; receiptIds?: string[]; id?: string; clientCode?: string } | null | undefined,
  warranty: Partial<SupplierWarrantyRecord> | null | undefined,
  clientReceipts: Array<Partial<Receipt>> = []
): boolean {
  if (!client || !warranty) return false;

  // 1. Direct Receipt ID match from verified clientReceipts list or client.receiptIds
  if (warranty.receiptId) {
    if (clientReceipts.some((r) => r.id === warranty.receiptId)) {
      return true;
    }
    if (client.receiptIds && client.receiptIds.includes(warranty.receiptId)) {
      return true;
    }
    // Explicitly tied to a specific receipt that does NOT belong to this client!
    return false;
  }

  // 2. Direct Consecutivo match from verified clientReceipts list
  if (warranty.receiptConsecutive) {
    if (clientReceipts.some((r) => r.consecutive === warranty.receiptConsecutive)) {
      return true;
    }
    // Explicitly tied to a specific consecutive that does NOT belong to this client!
    return false;
  }

  // 3. Fallback ONLY if warranty has NO receiptId and NO receiptConsecutive:
  // Requires matching verified phone or handle. NEVER match purely by single name!
  const clientContact = normalizeContact(client.phone);
  const warrantyContact = normalizeContact(warranty.clientPhone);

  if (clientContact.type !== "none" && warrantyContact.type !== "none") {
    if (clientContact.type === warrantyContact.type) {
      if (clientContact.type === "handle") {
        return clientContact.key === warrantyContact.key;
      }
      if (clientContact.type === "phone") {
        return matchPhones(client.phone, warranty.clientPhone);
      }
    }
  }

  return false;
}


/**
  * Extract base costs (per 1,000 units) and quick preset quantities for any Service,
  * seamlessly supporting both new smart cost center model and legacy quantities structure.
  */
export function getServiceBaseCosts(service: Service): {
  providerCostPer1000: number;
  suggestedPricePer1000: number;
  presets: number[];
} {
  let providerCostPer1000 = service.providerCostPer1000;
  let suggestedPricePer1000 = service.suggestedPricePer1000;

  // Fallback for legacy service format with quantities array
  if ((providerCostPer1000 === undefined || suggestedPricePer1000 === undefined) && service.quantities && service.quantities.length > 0) {
    const q1000 = service.quantities.find((q) => q.quantity === 1000) || service.quantities[0];
    if (q1000 && q1000.quantity > 0) {
      if (providerCostPer1000 === undefined) {
        providerCostPer1000 = (q1000.providerCost / q1000.quantity) * 1000;
      }
      if (suggestedPricePer1000 === undefined) {
        suggestedPricePer1000 = (q1000.suggestedPrice / q1000.quantity) * 1000;
      }
    }
  }

  // Fallback defaults if still undefined
  if (providerCostPer1000 === undefined || isNaN(providerCostPer1000)) providerCostPer1000 = 1810;
  if (suggestedPricePer1000 === undefined || isNaN(suggestedPricePer1000)) suggestedPricePer1000 = 15000;

  const presets = service.customPresets && service.customPresets.length > 0
    ? service.customPresets
    : [1000, 2000, 5000, 10000];

  return { providerCostPer1000, suggestedPricePer1000, presets };
}

/**
  * Calculates supplier cost in USD proportionally based on quantity and rate per 1,000 units.
  * Returns null if no USD cost configured.
  */
export function calculateSupplierCostUSD(providerCostUSDPer1000: number | undefined | null, quantity: number): number | null {
  if (providerCostUSDPer1000 === undefined || providerCostUSDPer1000 === null || isNaN(providerCostUSDPer1000) || providerCostUSDPer1000 <= 0) {
    return null;
  }
  const q = Math.max(0, quantity || 0);
  return (q / 1000) * providerCostUSDPer1000;
}

/**
  * Calculates supplier cost in COP based on USD cost and current TRM.
  * Formula: (quantity / 1000) * providerCostUSDPer1000 * TRM
  * Returns null if USD cost or TRM is missing/invalid.
  */
export function calculateSupplierCostCOP(providerCostUSDPer1000: number | undefined | null, quantity: number, trm: number | null): number | null {
  const costUSD = calculateSupplierCostUSD(providerCostUSDPer1000, quantity);
  if (costUSD === null || !trm || isNaN(trm) || trm <= 0) {
    return null;
  }
  return costUSD * trm;
}

/**
  * Automatically calculates provider cost and suggested selling price for any quantity based on service base prices.
  */
export function calculateServicePrices(service: Service, quantity: number): {
  providerCost: number;
  suggestedPrice: number;
} {
  const { providerCostPer1000, suggestedPricePer1000 } = getServiceBaseCosts(service);
  const q = Math.max(0, quantity || 0);

  // Simple, accurate proportional calculation
  const providerCost = Math.round((q / 1000) * providerCostPer1000);
  const suggestedPrice = Math.round((q / 1000) * suggestedPricePer1000);

  return { providerCost, suggestedPrice };
}

/**
  * Robust local-time date comparisons to eliminate UTC mismatch bugs.
  */
export function isSameDay(date1: Date | string, date2: Date | string): boolean {
  try {
    const d1 = new Date(date1);
    const d2 = new Date(date2);
    return (
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate()
    );
  } catch {
    return false;
  }
}

export function isSameMonth(date1: Date | string, date2: Date | string): boolean {
  try {
    const d1 = new Date(date1);
    const d2 = new Date(date2);
    return d1.getFullYear() === d2.getFullYear() && d1.getMonth() === d2.getMonth();
  } catch {
    return false;
  }
}

/* ==========================================================================
   SUPPLIER WARRANTY TRACKING TYPES
   ========================================================================== */

export type SupplierWarrantyStatus =
  | "en_espera"
  | "resuelto"
  | "rechazado"
  | "reclamado_nuevamente";

export interface SupplierWarrantyRecord {
  id: string; // Firestore document ID
  providerOrderId: string; // ID del pedido con el proveedor (ej. "8492019" o "8492019, 8492020")
  providerOrderIds?: string[]; // Lista de IDs individuales
  receiptId?: string; // ID del comprobante asociado (opcional)
  receiptConsecutive?: number; // Consecutivo de comprobante ej. 45
  clientId?: string; // ID único del cliente asociado
  clientCode?: string; // Código de 4 dígitos del cliente (ej. 0001, 0023)
  clientName: string; // Nombre del cliente
  clientPhone?: string;
  serviceName: string; // Servicio ej. "Instagram - Seguidores"
  quantity?: number;
  sentDate: string; // Fecha y hora de envío al proveedor (formato ISO o YYYY-MM-DDTHH:mm)
  expectedResponseHours: number; // Horas límite de respuesta del proveedor (ej. 24, 48, 72)
  status: SupplierWarrantyStatus;
  reason?: string; // Motivo de la garantía (ej. "Caída de seguidores", "No llegaron", "Reposición")
  targetAccountOrUrl?: string; // Usuario o URL de destino
  supplierNotes?: string; // Notas de seguimiento o respuesta del proveedor
  resolvedDate?: string; // Fecha de resolución
  claimedAgainCount?: number; // Contador de re-reclamos
  isReopenedFromCancelled?: boolean; // Indica si proviene de un pedido o garantía cancelada
  originalReceiptConsecutive?: number; // Consecutivo original del comprobante (ej: 45)
  originalReceiptId?: string; // ID original del comprobante
  previousProviderOrderId?: string; // ID(s) previos de orden del proveedor cancelados
  previousWarrantyId?: string; // ID de garantía previa asociada si existió
  reopenReason?: string; // Motivo de reapertura / reenvío
  reopenDate?: string; // Fecha y hora de reapertura
  traceabilityNotes?: string; // Bitácora y trazabilidad detallada
  createdAt: string;
}

export interface ReopenWarrantyParams {
  receiptId: string;
  newProviderOrderId?: string;
  reason: string;
  expectedResponseHours?: number;
  previousWarrantyId?: string;
  customNotes?: string;
  reactivateOrderToInProcess?: boolean;
}

export function getLocalDatetimeInputValue(dateInput?: Date | string | number): string {
  if (!dateInput) {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    const hours = String(now.getHours()).padStart(2, "0");
    const minutes = String(now.getMinutes()).padStart(2, "0");
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  }

  let d: Date;
  if (dateInput instanceof Date) {
    d = dateInput;
  } else if (typeof dateInput === "string") {
    // If it's already a simple local datetime-local format "YYYY-MM-DDTHH:mm" without timezone info
    if (/^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}/.test(dateInput) && !dateInput.includes("Z") && !dateInput.includes("+")) {
      return dateInput.slice(0, 16).replace(" ", "T");
    }
    d = new Date(dateInput);
  } else {
    d = new Date(dateInput);
  }

  if (isNaN(d.getTime())) return "";
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hours = String(d.getHours()).padStart(2, "0");
  const minutes = String(d.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function parseLocalDatetimeInput(value: string): Date {
  if (!value) return new Date();
  if (value.includes("Z") || value.includes("+") || (value.length > 19 && value.includes("-", 10))) {
    const d = new Date(value);
    if (!isNaN(d.getTime())) return d;
  }
  
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (match) {
    const year = parseInt(match[1], 10);
    const month = parseInt(match[2], 10) - 1;
    const day = parseInt(match[3], 10);
    const hours = parseInt(match[4], 10);
    const minutes = parseInt(match[5], 10);
    const seconds = match[6] ? parseInt(match[6], 10) : 0;
    return new Date(year, month, day, hours, minutes, seconds);
  }
  
  const fallback = new Date(value);
  return isNaN(fallback.getTime()) ? new Date() : fallback;
}

export function getSupplierWarrantyTimeStatus(record: SupplierWarrantyRecord): {
  hoursElapsed: number;
  daysElapsed: number;
  hoursRemaining: number;
  isOverdue: boolean;
  deadlineDate: Date;
  statusLabel: string;
  statusColor: string;
  badgeBg: string;
} {
  const sent = new Date(record.sentDate);
  const now = new Date();
  
  const diffMs = now.getTime() - sent.getTime();
  const hoursElapsed = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60)));
  const daysElapsed = Math.floor(hoursElapsed / 24);
  
  const expectedHours = record.expectedResponseHours || 48;
  const expectedMs = expectedHours * 60 * 60 * 1000;
  const deadlineDate = new Date(sent.getTime() + expectedMs);
  
  const remainingMs = deadlineDate.getTime() - now.getTime();
  let hoursRemaining = Math.round(remainingMs / (1000 * 60 * 60));

  // Cap at expected hours if sent date was set in the slight future due to local timezone drift
  if (hoursRemaining > expectedHours && diffMs < 0) {
    hoursRemaining = expectedHours;
  }
  
  const isPending = record.status === "en_espera" || record.status === "reclamado_nuevamente";
  const isOverdue = isPending && hoursRemaining <= 0;
  
  let statusLabel = "";
  let statusColor = "";
  let badgeBg = "";
  
  if (record.status === "resuelto") {
    statusLabel = "Resuelto por Proveedor";
    statusColor = "text-emerald-700";
    badgeBg = "bg-emerald-50 text-emerald-800 border-emerald-200";
  } else if (record.status === "rechazado") {
    statusLabel = "Rechazado por Proveedor";
    statusColor = "text-rose-700";
    badgeBg = "bg-rose-50 text-rose-800 border-rose-200";
  } else if (isOverdue) {
    const overdueHours = Math.abs(hoursRemaining);
    const overdueDays = Math.floor(overdueHours / 24);
    const overdueStr = overdueDays > 0 ? `${overdueDays}d ${overdueHours % 24}h` : `${overdueHours}h`;
    statusLabel = `¡Tiempo Excedido! (+${overdueStr})`;
    statusColor = "text-red-700 font-bold";
    badgeBg = "bg-red-50 text-red-800 border-red-200 animate-pulse";
  } else if (hoursRemaining <= 6) {
    statusLabel = `Por vencer (${hoursRemaining}h restantes)`;
    statusColor = "text-amber-700 font-bold";
    badgeBg = "bg-amber-50 text-amber-800 border-amber-200";
  } else {
    statusLabel = `En tiempo (${hoursRemaining}h restantes)`;
    statusColor = "text-blue-700";
    badgeBg = "bg-blue-50 text-blue-800 border-blue-200";
  }
  
  return {
    hoursElapsed,
    daysElapsed,
    hoursRemaining,
    isOverdue,
    deadlineDate,
    statusLabel,
    statusColor,
    badgeBg
  };
}

/**
 * Prefix determination for custom/differentiated services
 * (Tarjetas Digitales, Diseño, Web, Optimización, Publicidad, etc.)
 * Completely distinct from standard SMM follower order IDs.
 */
export function getCustomServicePrefix(category: string = "", serviceName: string = ""): string {
  const text = `${category} ${serviceName}`.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  
  if (text.includes("tarjeta") || text.includes("card") || text.includes("nfc") || text.includes("perfil")) {
    return "TDIG"; // Tarjetas Digitales
  }
  if (text.includes("diseno") || text.includes("logo") || text.includes("banner") || text.includes("flyer")) {
    return "DSGN"; // Diseño Gráfico
  }
  if (text.includes("web") || text.includes("dominio") || text.includes("hosting") || text.includes("landing")) {
    return "WEB"; // Páginas Web
  }
  if (text.includes("app") || text.includes("software") || text.includes("bot")) {
    return "SOFT"; // Software / App
  }
  if (text.includes("optimiz") || text.includes("auditoria") || text.includes("seo")) {
    return "OPTM"; // Optimización
  }
  if (text.includes("publicidad") || text.includes("pauta") || text.includes("ads") || text.includes("campana") || text.includes("gestion")) {
    return "PUBL"; // Gestión de Publicidad
  }
  if (text.includes("servicio digital") || text.includes("digital")) {
    return "SDIG"; // Servicios Digitales
  }
  return "ESP"; // Servicios Especiales / Otros
}

/**
 * Generates an automatic, unique, differentiated code for custom services.
 * Format: PREFIX-XXXXX (e.g. TDIG-48201, OPTM-93821, PUBL-52910)
 * Never overlaps or collides with SMM follower order numbers.
 */
export function generateCustomServiceCode(category: string = "", serviceName: string = ""): string {
  const prefix = getCustomServicePrefix(category, serviceName);
  const randomNum = Math.floor(10000 + Math.random() * 90000); // 5 digits
  return `${prefix}-${randomNum}`;
}

/**
 * Checks if a given code or item belongs to a custom/differentiated service.
 */
export function isCustomServiceCode(code: string = ""): boolean {
  if (!code) return false;
  const upper = String(code).trim().toUpperCase();
  return (
    upper.startsWith("TDIG-") ||
    upper.startsWith("OPTM-") ||
    upper.startsWith("PUBL-") ||
    upper.startsWith("DSGN-") ||
    upper.startsWith("WEB-") ||
    upper.startsWith("SOFT-") ||
    upper.startsWith("SDIG-") ||
    upper.startsWith("ESP-") ||
    upper.startsWith("SRV-")
  );
}

/**
 * Returns human-readable label for the code (e.g., Cód. Tarjeta Digital, Cód. Optimización, ID Pedido)
 */
export function getOrderIdTypeLabel(code: string = "", isCustomItem?: boolean): string {
  if (isCustomItem || isCustomServiceCode(code)) {
    const upper = String(code || "").trim().toUpperCase();
    if (upper.startsWith("TDIG-")) return "Cód. Tarjeta Digital";
    if (upper.startsWith("OPTM-")) return "Cód. Optimización";
    if (upper.startsWith("PUBL-")) return "Cód. Publicidad";
    if (upper.startsWith("WEB-")) return "Cód. Servicio Web";
    if (upper.startsWith("DSGN-")) return "Cód. Diseño";
    if (upper.startsWith("SDIG-")) return "Cód. Servicio Digital";
    return "Cód. Servicio";
  }
  return "ID Pedido";
}

export interface ProviderOrderSyncResult {
  orderId: string;
  found: boolean;
  rawStatus: string; // e.g. "Completed", "In progress", "Canceled", "Partial"
  mappedStatus: "procesando" | "en_proceso" | "parcial" | "completado" | "cancelado" | "desconocido";
  startCount?: string | number | null;
  remains?: string | number | null;
  quantity?: string | number | null;
  charge?: string | null;
  currency?: string | null;
  error?: string;
}

export interface ProviderApiConfig {
  configured: boolean;
  providerUrl: string | null;
  providerType: string;
  maskedKey: string | null;
  message?: string;
}

export interface InstagramProfileData {
  username: string;
  followersCount: number | null;
  followingCount?: number | null;
  mediaCount?: number | null;
  fullName?: string | null;
  biography?: string | null;
  profilePicUrl?: string | null;
  isPrivate?: boolean;
  verified?: boolean;
  source: 'rapidapi' | 'direct_web' | 'cache' | 'simulated' | 'not_found';
  error?: string;
  updatedAt?: string;
}

/**
 * Cleanly extracts an Instagram username from an input string (@handle, URL, or plain name).
 */
export function extractInstagramUsername(input?: string | null): string | null {
  if (!input) return null;
  const trimmed = String(input).trim();
  if (!trimmed) return null;

  // Match @username
  if (trimmed.startsWith('@')) {
    const clean = trimmed.slice(1).split(/[/?#\s]/)[0];
    return clean || null;
  }

  // Match URL: instagram.com/username
  const urlMatch = trimmed.match(/(?:https?:\/\/)?(?:www\.)?instagram\.com\/([a-zA-Z0-9._]+)/i);
  if (urlMatch && urlMatch[1] && !['p', 'reel', 'stories', 'explore', 'direct'].includes(urlMatch[1])) {
    return urlMatch[1];
  }

  // If plain username without spaces or special characters
  if (/^[a-zA-Z0-9._]{2,30}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

/**
 * Private item fields stored exclusively in `receipts_private/{receiptId}`
 */
export interface ReceiptItemPrivate {
  id: string;
  serviceId?: string;
  suggestedPrice?: number;
  providerCostAtPurchase?: number;
  providerCostUSD?: number | null;
  providerCostCOP?: number | null;
  trmUsed?: number | null;
  trmDate?: string | null;
  orderId?: string;
  orderIds?: string[];
  previousOrderId?: string;
  resendDate?: string;
  resendNote?: string;
}

/**
 * Private receipt document stored in `receipts_private/{receiptId}` (Admin-only)
 */
export interface ReceiptPrivateData {
  receiptId: string;
  clientId?: string;
  internalNotes?: string;
  totalProviderCost?: number;
  totalProviderCostUSD?: number | null;
  totalProfit?: number;
  trmUsed?: number | null;
  trmDate?: string | null;
  servicesPrivate?: ReceiptItemPrivate[];
  updatedAt?: string;
  migratedAt?: string;
}

export interface ReceiptsPrivateMigrationStatus {
  running: boolean;
  total: number;
  processed: number;
  migrated: number;
  pendingCount: number;
  completed: boolean;
  lastRunAt?: string | null;
  error?: string | null;
}

export const RECEIPT_PRIVATE_ROOT_FIELDS = [
  "internalNotes",
  "totalProviderCost",
  "totalProviderCostUSD",
  "totalProfit",
  "trmUsed",
  "trmDate",
  "clientId",
] as const;

export const RECEIPT_ITEM_PRIVATE_FIELDS = [
  "providerCostAtPurchase",
  "providerCostUSD",
  "providerCostCOP",
  "trmUsed",
  "trmDate",
  "suggestedPrice",
  "previousOrderId",
  "resendDate",
  "resendNote",
] as const;

/**
 * Sanitizes a single ReceiptItem so only public fields remain for `receipts/{receiptId}`.
 */
export function sanitizePublicReceiptItem(item: Partial<ReceiptItem>, fallbackId?: string): Record<string, any> {
  const pub: Record<string, any> = {
    id: String(item.id || fallbackId || ""),
    socialNetworkId: String(item.socialNetworkId || "general"),
    socialNetworkName: String(item.socialNetworkName || "General"),
    serviceId: String(item.serviceId || "custom"),
    serviceName: String(item.serviceName || "Servicio"),
    quantity: Number(item.quantity) || 0,
    chargedPrice: Number(item.chargedPrice) || 0,
  };

  if (item.orderId !== undefined) pub.orderId = item.orderId;
  if (item.orderIds !== undefined) pub.orderIds = item.orderIds;
  if (item.serviceCode !== undefined) pub.serviceCode = item.serviceCode;
  if (item.customCategory !== undefined) pub.customCategory = item.customCategory;
  if (item.isResent !== undefined) pub.isResent = item.isResent;
  if (item.targetAccount !== undefined) pub.targetAccount = item.targetAccount;
  if (item.startCount !== undefined) pub.startCount = item.startCount;
  if (item.currentCount !== undefined) pub.currentCount = item.currentCount;
  if (item.remains !== undefined) pub.remains = item.remains;
  if (item.delivered !== undefined) pub.delivered = item.delivered;
  if (item.mappedStatus !== undefined) pub.mappedStatus = item.mappedStatus;
  if (item.rawStatus !== undefined) pub.rawStatus = item.rawStatus;
  if (item.lastSyncedAt !== undefined) pub.lastSyncedAt = item.lastSyncedAt;

  return pub;
}

/**
 * Merges MazSocialMarket sync results into receipt services so public tracking
 * always has up-to-date customer-facing metrics (startCount, remains, delivered, status).
 */
export function mergeProviderResultsIntoServices(
  services: ReceiptItem[],
  providerResults: ProviderOrderSyncResult[]
): {
  services: ReceiptItem[];
  metricsChanged: boolean;
  determinedStatus: "completado" | "en_proceso" | "parcial" | "procesando" | "cancelado" | null;
  rawStatusSummary: string;
} {
  const resultMap = new Map<string, ProviderOrderSyncResult>();
  (providerResults || []).forEach((res) => {
    if (res && res.orderId) {
      resultMap.set(String(res.orderId).replace(/^#/, "").trim(), res);
    }
  });

  const foundAll: ProviderOrderSyncResult[] = [];
  let metricsChanged = false;
  const nowIso = new Date().toISOString();

  const updatedServices = (services || []).map((item) => {
    const itemNumericIds = getItemOrderIds(item)
      .filter((id) => !/^PED-\d+$/i.test(id.trim()))
      .flatMap((id) => id.match(/\d{3,}/g) || []);

    const matched = itemNumericIds
      .map((id) => resultMap.get(id))
      .filter((r): r is ProviderOrderSyncResult => Boolean(r && r.found));

    if (matched.length === 0) {
      return item;
    }

    matched.forEach((m) => foundAll.push(m));

    const allCompleted = matched.every((m) => m.mappedStatus === "completado");
    const anyPartial = matched.some((m) => m.mappedStatus === "parcial");
    const anyProcessing = matched.some((m) => m.mappedStatus === "procesando");
    const anyInProcess = matched.some((m) => m.mappedStatus === "en_proceso");
    const anyCanceled = matched.some((m) => m.mappedStatus === "cancelado");

    let itemMappedStatus: ReceiptStatus = "en_proceso";
    if (allCompleted) itemMappedStatus = "completado";
    else if (anyPartial) itemMappedStatus = "parcial";
    else if (anyProcessing) itemMappedStatus = "procesando";
    else if (anyInProcess) itemMappedStatus = "en_proceso";
    else if (anyCanceled) itemMappedStatus = "cancelado";

    const firstStartRaw = matched[0]?.startCount;
    const parsedProviderStart =
      firstStartRaw !== undefined &&
      firstStartRaw !== null &&
      String(firstStartRaw).trim() !== "" &&
      !isNaN(Number(firstStartRaw))
        ? Number(firstStartRaw)
        : null;

    const nextStartCount =
      item.startCount !== undefined && item.startCount !== null
        ? Number(item.startCount)
        : parsedProviderStart;

    const numericRemainsList = matched
      .map((m) =>
        m.remains !== undefined &&
        m.remains !== null &&
        String(m.remains).trim() !== "" &&
        !isNaN(Number(m.remains))
          ? Number(m.remains)
          : null
      );
    const hasAllRemains =
      numericRemainsList.length > 0 && numericRemainsList.every((v) => v !== null);

    const qty = Number(item.quantity) || 0;
    let nextRemains: number | null =
      itemMappedStatus === "completado"
        ? 0
        : hasAllRemains
        ? numericRemainsList.reduce<number>((sum, v) => sum + (v || 0), 0)
        : item.remains ?? null;

    if (nextRemains !== null && nextRemains < 0) nextRemains = 0;

    let nextDelivered: number | null = item.delivered ?? null;
    if (itemMappedStatus === "completado") {
      nextDelivered = qty > 0 ? qty : null;
    } else if (nextRemains !== null && qty > 0) {
      nextDelivered = Math.max(0, qty - nextRemains);
    }

    const nextRawStatus = matched
      .map((m) => m.rawStatus)
      .filter(Boolean)
      .join(", ");

    if (
      item.mappedStatus !== itemMappedStatus ||
      (nextStartCount !== null && item.startCount !== nextStartCount) ||
      (nextRemains !== null && item.remains !== nextRemains) ||
      (nextDelivered !== null && item.delivered !== nextDelivered) ||
      (nextRawStatus && item.rawStatus !== nextRawStatus)
    ) {
      metricsChanged = true;
    }

    const nextItem: ReceiptItem = {
      ...item,
      mappedStatus: itemMappedStatus,
      rawStatus: nextRawStatus || item.rawStatus,
      lastSyncedAt: nowIso,
    };
    if (nextStartCount !== null) nextItem.startCount = nextStartCount;
    if (nextRemains !== null) nextItem.remains = nextRemains;
    if (nextDelivered !== null) nextItem.delivered = nextDelivered;

    return nextItem;
  });

  let determinedStatus: "completado" | "en_proceso" | "parcial" | "procesando" | "cancelado" | null = null;
  if (foundAll.length > 0) {
    const allCompleted = foundAll.every((r) => r.mappedStatus === "completado");
    const anyPartial = foundAll.some((r) => r.mappedStatus === "parcial");
    const anyProcessing = foundAll.some((r) => r.mappedStatus === "procesando");
    const anyInProcess = foundAll.some((r) => r.mappedStatus === "en_proceso");
    const anyCanceled = foundAll.some((r) => r.mappedStatus === "cancelado");

    if (allCompleted) determinedStatus = "completado";
    else if (anyPartial) determinedStatus = "parcial";
    else if (anyProcessing) determinedStatus = "procesando";
    else if (anyInProcess) determinedStatus = "en_proceso";
    else if (anyCanceled) determinedStatus = "cancelado";
    else determinedStatus = "en_proceso";
  }

  const rawStatusSummary = foundAll.map((f) => `#${f.orderId}: ${f.rawStatus}`).join(", ");

  return {
    services: updatedServices,
    metricsChanged,
    determinedStatus,
    rawStatusSummary,
  };
}

/**
 * Extracts private fields from a single ReceiptItem for `receipts_private/{receiptId}`.
 */
export function extractPrivateReceiptItem(item: Partial<ReceiptItem>, fallbackId?: string): ReceiptItemPrivate {
  const priv: ReceiptItemPrivate = {
    id: String(item.id || fallbackId || ""),
    serviceId: item.serviceId ? String(item.serviceId) : undefined,
    suggestedPrice: Number(item.suggestedPrice) || 0,
    providerCostAtPurchase: Number(item.providerCostAtPurchase) || 0,
  };

  if (item.providerCostUSD !== undefined) priv.providerCostUSD = item.providerCostUSD;
  if (item.providerCostCOP !== undefined) priv.providerCostCOP = item.providerCostCOP;
  if (item.trmUsed !== undefined) priv.trmUsed = item.trmUsed;
  if (item.trmDate !== undefined) priv.trmDate = item.trmDate;
  if (item.orderId !== undefined) priv.orderId = item.orderId;
  if (item.orderIds !== undefined) priv.orderIds = item.orderIds;
  if (item.previousOrderId !== undefined) priv.previousOrderId = item.previousOrderId;
  if (item.resendDate !== undefined) priv.resendDate = item.resendDate;
  if (item.resendNote !== undefined) priv.resendNote = item.resendNote;

  return priv;
}

/**
 * Splits a full Receipt object into its public (`receipts/{id}`) and private (`receipts_private/{id}`) documents.
 */
export function splitReceiptIntoPublicAndPrivate(
  receipt: Partial<Receipt>,
  receiptId: string
): {
  publicData: Record<string, any>;
  privateData: ReceiptPrivateData;
} {
  const servicesList = Array.isArray(receipt.services) ? receipt.services : [];
  const publicServices = servicesList.map((srv, idx) =>
    sanitizePublicReceiptItem(srv, `${receiptId}_srv_${idx}`)
  );
  const privateServices = servicesList.map((srv, idx) =>
    extractPrivateReceiptItem(srv, `${receiptId}_srv_${idx}`)
  );

  const publicData: Record<string, any> = {
    consecutive: Number(receipt.consecutive) || 0,
    clientName: String(receipt.clientName ?? ""),
    clientPhone: String(receipt.clientPhone ?? ""),
    date: String(receipt.date || new Date().toISOString()),
    services: publicServices,
    subtotal: Number(receipt.subtotal) || 0,
    totalCharged: Number(receipt.totalCharged) || 0,
    warranty: String(receipt.warranty ?? "30 días"),
    thankYouMessage: String(receipt.thankYouMessage ?? ""),
    status: receipt.status || "en_proceso",
  };

  if (receipt.targetAccount !== undefined) publicData.targetAccount = receipt.targetAccount;
  if (receipt.initialFollowers !== undefined) publicData.initialFollowers = receipt.initialFollowers;
  if (receipt.currentFollowers !== undefined) publicData.currentFollowers = receipt.currentFollowers;

  const privateData: ReceiptPrivateData = {
    receiptId,
    clientId: receipt.clientId,
    internalNotes: receipt.internalNotes ?? "",
    totalProviderCost: Number(receipt.totalProviderCost) || 0,
    totalProviderCostUSD: receipt.totalProviderCostUSD ?? null,
    totalProfit: Number(receipt.totalProfit) || 0,
    trmUsed: receipt.trmUsed ?? null,
    trmDate: receipt.trmDate ?? null,
    servicesPrivate: privateServices,
    updatedAt: new Date().toISOString(),
  };

  return { publicData, privateData };
}

/**
 * Splits a partial Receipt update patch into `publicPatch` (for `receipts/{id}`)
 * and `privatePatch` (for `receipts_private/{id}`).
 */
export function splitReceiptPatchIntoPublicAndPrivate(
  patch: Partial<Receipt>,
  receiptId: string
): {
  publicPatch: Record<string, any>;
  privatePatch: Record<string, any>;
} {
  const publicPatch: Record<string, any> = {};
  const privatePatch: Record<string, any> = {};

  const privateRootSet = new Set<string>(RECEIPT_PRIVATE_ROOT_FIELDS);

  for (const [key, value] of Object.entries(patch)) {
    if (key === "id") continue;
    if (key === "services" && Array.isArray(value)) {
      publicPatch.services = value.map((srv, idx) =>
        sanitizePublicReceiptItem(srv, `${receiptId}_srv_${idx}`)
      );
      privatePatch.servicesPrivate = value.map((srv, idx) =>
        extractPrivateReceiptItem(srv, `${receiptId}_srv_${idx}`)
      );
    } else if (privateRootSet.has(key)) {
      privatePatch[key] = value;
    } else {
      publicPatch[key] = value;
    }
  }

  if (Object.keys(privatePatch).length > 0) {
    privatePatch.receiptId = receiptId;
    privatePatch.updatedAt = new Date().toISOString();
  }

  return { publicPatch, privatePatch };
}

/**
 * Checks if a raw document from `receipts/{id}` still contains any unmigrated internal fields
 * at the root level or inside `services[]`.
 */
export function hasUnmigratedPrivateFieldsInPublicReceipt(raw: Record<string, any> | undefined | null): boolean {
  if (!raw || typeof raw !== "object") return false;

  for (const field of RECEIPT_PRIVATE_ROOT_FIELDS) {
    if (field in raw && raw[field] !== undefined) {
      return true;
    }
  }

  if (Array.isArray(raw.services)) {
    for (const item of raw.services) {
      if (item && typeof item === "object") {
        for (const itemField of RECEIPT_ITEM_PRIVATE_FIELDS) {
          if (itemField in item && item[itemField] !== undefined) {
            return true;
          }
        }
      }
    }
  }

  return false;
}
