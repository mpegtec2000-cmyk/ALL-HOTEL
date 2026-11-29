'use client'

import { useState, useEffect, useMemo, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import QRCode from 'qrcode'
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Home,
  Landmark,
  Loader2,
  Lock,
  MessageCircle,
  QrCode,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
  AlertTriangle,
  UserCheck,
  UserPlus,
  LogIn,
  LogOut,
  Tag,
  Percent,
} from 'lucide-react'
import { OFFICIAL_ROOM_CATEGORIES, computeHotelQuote, formatCLP } from '@/lib/pricing'
import {
  ClientSessionCookie,
  COOKIE_KEYS,
  clearClientSessionCookie,
  fastCachedFetch,
  getBookingDraftCookie,
  getClientSessionCookie,
  saveBookingDraftCookie,
  saveClientSessionCookie,
  setFastCookie,
} from '@/lib/speed-cookies'
import { Booking, PaymentMethod, PaymentRecord, RoomCategory, RoomCategorySlug } from '@/types/saas'

function ReservarContent() {
  const searchParams = useSearchParams()

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
  const [categories, setCategories] = useState<RoomCategory[]>(OFFICIAL_ROOM_CATEGORIES)
  const [soldOutByCategory, setSoldOutByCategory] = useState<Record<string, string[]>>({})

  // Step 1: Room & Dates
  const [selectedRoom, setSelectedRoom] = useState<RoomCategorySlug>('superior_matrimonial')
  const [checkInDate, setCheckInDate] = useState('')
  const [checkOutDate, setCheckOutDate] = useState('')
  const [guestsCount, setGuestsCount] = useState(2)

  // Step 2: Dual Mode (Invitado vs Cliente Registrado) + Guest & Parking
  const [bookingMode, setBookingMode] = useState<'invitado' | 'cliente'>('invitado')
  const [loggedClient, setLoggedClient] = useState<ClientSessionCookie | null>(null)
  const [clientAuthTab, setClientAuthTab] = useState<'login' | 'register'>('login')
  const [loginEmailInput, setLoginEmailInput] = useState('')
  const [loginPassInput, setLoginPassInput] = useState('')
  const [authLoading, setAuthLoading] = useState(false)
  const [authFeedback, setAuthFeedback] = useState('')
  const [createAccountOnGuestBooking, setCreateAccountOnGuestBooking] = useState(false)
  const [guestNewAccountPassword, setGuestNewAccountPassword] = useState('')

  const [clientName, setClientName] = useState('')
  const [clientEmail, setClientEmail] = useState('')
  const [clientPhone, setClientPhone] = useState('')
  const [clientRut, setClientRut] = useState('')
  const [requiresParking, setRequiresParking] = useState(true)
  const [vehiclePlate, setVehiclePlate] = useState('')
  const [specialRequests, setSpecialRequests] = useState('')

  // Discount Coupon State
  const [couponInput, setCouponInput] = useState('')
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string
    description: string
    discountType: 'percentage' | 'fixed_amount'
    discountValue: number
    discountAmount: number
    finalTotal: number
  } | null>(null)
  const [couponLoading, setCouponLoading] = useState(false)
  const [couponFeedback, setCouponFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  // Step 3: Online Payment Gateway
  const [pendingBooking, setPendingBooking] = useState<Booking | null>(null)
  const [paymentMode, setPaymentMode] = useState<'full_100' | 'deposit_50'>('full_100')
  const [gateway, setGateway] = useState<PaymentMethod>('webpay_tarjeta')
  const [cardNumber, setCardNumber] = useState('')
  const [cardHolder, setCardHolder] = useState('')
  const [cardExpiry, setCardExpiry] = useState('')
  const [cardCvv, setCardCvv] = useState('')
  const [installments, setInstallments] = useState(1)
  const [transferRef, setTransferRef] = useState('')

  // Step 4: Confirmed Result
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null)
  const [approvedPayment, setApprovedPayment] = useState<PaymentRecord | null>(null)
  const [qrDataUrl, setQrDataUrl] = useState('')

  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  // Initialize from query params + cookie draft cache + default dates
  useEffect(() => {
    const qRoom = searchParams.get('room') as RoomCategorySlug | null
    const qIn = searchParams.get('checkIn')
    const qOut = searchParams.get('checkOut')
    const qModo = searchParams.get('modo')
    const qCupon = searchParams.get('cupon') || searchParams.get('coupon')
    if (qCupon) setCouponInput(qCupon.toUpperCase())
    const draft = getBookingDraftCookie()
    const clientSession = getClientSessionCookie()

    if (clientSession?.email) {
      setLoggedClient(clientSession)
      if (qModo !== 'invitado') {
        setBookingMode('cliente')
      }
      setClientName(clientSession.name)
      setClientEmail(clientSession.email)
      setClientPhone(clientSession.phone)
      setClientRut(clientSession.rutOrPassport)
      if (clientSession.vehiclePlate) setVehiclePlate(clientSession.vehiclePlate)
    } else if (qModo === 'cliente') {
      setBookingMode('cliente')
    } else {
      setBookingMode('invitado')
    }

    const initialRoom =
      (qRoom && OFFICIAL_ROOM_CATEGORIES.some((c) => c.slug === qRoom) ? qRoom : null) ||
      (draft?.roomCategory && OFFICIAL_ROOM_CATEGORIES.some((c) => c.slug === draft.roomCategory)
        ? draft.roomCategory
        : null)

    if (initialRoom) {
      setSelectedRoom(initialRoom)
      const cat = OFFICIAL_ROOM_CATEGORIES.find((c) => c.slug === initialRoom)
      if (cat) setGuestsCount(Math.min(draft?.guestsCount || 2, cat.maxGuests))
    }

    if (draft?.clientName) setClientName(draft.clientName)
    if (draft?.clientEmail) setClientEmail(draft.clientEmail)
    if (draft?.clientPhone) setClientPhone(draft.clientPhone)
    if (draft?.clientRut) setClientRut(draft.clientRut)
    if (draft?.vehiclePlate) setVehiclePlate(draft.vehiclePlate)

    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    const plusTwo = new Date()
    plusTwo.setDate(plusTwo.getDate() + 3)
    const defIn = tomorrow.toISOString().split('T')[0]
    const defOut = plusTwo.toISOString().split('T')[0]

    setCheckInDate(qIn || (draft?.checkInDate && draft.checkInDate >= defIn ? draft.checkInDate : defIn))
    setCheckOutDate(qOut || (draft?.checkOutDate && draft.checkOutDate > defIn ? draft.checkOutDate : defOut))

    fastCachedFetch<{
      success?: boolean
      data?: { categories?: RoomCategory[]; soldOutByCategory?: Record<string, string[]> }
    }>('/api/v1/availability', 'arh_availability_cache', 180, (fresh) => {
      if (fresh?.success && fresh.data) {
        if (Array.isArray(fresh.data.categories)) setCategories(fresh.data.categories)
        if (fresh.data.soldOutByCategory) setSoldOutByCategory(fresh.data.soldOutByCategory)
      }
    })
      .then((res) => {
        if (res?.success && res.data) {
          if (Array.isArray(res.data.categories)) setCategories(res.data.categories)
          if (res.data.soldOutByCategory) setSoldOutByCategory(res.data.soldOutByCategory)
        }
      })
      .catch(() => {})
  }, [searchParams])

  // Persist user selections in fast cookie so navigation/refresh is 0ms
  useEffect(() => {
    if (!checkInDate || !checkOutDate) return
    saveBookingDraftCookie({
      roomCategory: selectedRoom,
      checkInDate,
      checkOutDate,
      guestsCount,
      clientName,
      clientEmail,
      clientPhone,
      clientRut,
      vehiclePlate,
    })
  }, [
    selectedRoom,
    checkInDate,
    checkOutDate,
    guestsCount,
    clientName,
    clientEmail,
    clientPhone,
    clientRut,
    vehiclePlate,
  ])

  // Save confirmed booking code in cookie for instant lookup in /mi-reserva
  useEffect(() => {
    if (confirmedBooking?.id) {
      setFastCookie(COOKIE_KEYS.LAST_BOOKING_CODE, confirmedBooking.id, 30)
    }
  }, [confirmedBooking?.id])

  // Generate Cryptographic QR when confirmed
  useEffect(() => {
    if (confirmedBooking?.id) {
      const payloadToEncode = confirmedBooking.qrToken || confirmedBooking.id
      QRCode.toDataURL(payloadToEncode, {
        width: 260,
        margin: 2,
        errorCorrectionLevel: 'H',
        color: { dark: '#000000', light: '#FFFFFF' },
      })
        .then(setQrDataUrl)
        .catch(() => {})
    }
  }, [confirmedBooking?.id, confirmedBooking?.qrToken])

  const activeCategory = useMemo(
    () => categories.find((c) => c.slug === selectedRoom) || categories[0],
    [categories, selectedRoom]
  )

  // Clamp guests count when room changes
  useEffect(() => {
    if (guestsCount > activeCategory.maxGuests) {
      setGuestsCount(activeCategory.maxGuests)
    }
  }, [activeCategory, guestsCount])

  const quote = useMemo(() => {
    if (!checkInDate || !checkOutDate) return null
    return computeHotelQuote({
      roomCategory: selectedRoom,
      checkInDate,
      checkOutDate,
      customCategories: categories,
    })
  }, [selectedRoom, checkInDate, checkOutDate, categories])

  const hasConflict = useMemo(() => {
    if (!checkInDate || !checkOutDate) return false
    const soldDates = soldOutByCategory[selectedRoom] || []
    const cur = new Date(checkInDate + 'T12:00:00')
    const end = new Date(checkOutDate + 'T12:00:00')
    while (cur < end) {
      const dStr = cur.toISOString().split('T')[0]
      if (soldDates.includes(dStr)) return true
      cur.setDate(cur.getDate() + 1)
    }
    return false
  }, [checkInDate, checkOutDate, selectedRoom, soldOutByCategory])

  const effectiveTotal = useMemo(() => {
    if (!quote) return 0
    if (appliedCoupon) {
      if (appliedCoupon.discountType === 'percentage') {
        const disc = Math.round((quote.totalAmount * appliedCoupon.discountValue) / 100)
        return Math.max(0, quote.totalAmount - disc)
      } else {
        return Math.max(0, quote.totalAmount - appliedCoupon.discountValue)
      }
    }
    return quote.totalAmount
  }, [quote, appliedCoupon])

  const effectiveDiscount = useMemo(() => {
    if (!quote || !appliedCoupon) return 0
    return Math.max(0, quote.totalAmount - effectiveTotal)
  }, [quote, appliedCoupon, effectiveTotal])

  async function handleApplyCoupon(e?: React.FormEvent) {
    if (e) e.preventDefault()
    if (!couponInput.trim()) return
    if (!quote || quote.totalAmount <= 0) {
      setCouponFeedback({ type: 'error', message: 'Selecciona tus fechas primero para aplicar un cupón.' })
      return
    }
    setCouponLoading(true)
    setCouponFeedback(null)
    try {
      const res = await fetch('/api/v1/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: couponInput.trim(),
          nightsCount: quote.nightsCount,
          subtotalAmount: quote.totalAmount,
        }),
      })
      const json = await res.json()
      if (json.valid && json.coupon) {
        setAppliedCoupon({
          code: json.coupon.code,
          description: json.coupon.description,
          discountType: json.coupon.discountType,
          discountValue: json.coupon.discountValue,
          discountAmount: json.discountAmount,
          finalTotal: json.finalTotal,
        })
        setCouponFeedback({
          type: 'success',
          message: `¡Cupón ${json.coupon.code} aplicado! Ahorras ${formatCLP(json.discountAmount)}.`,
        })
      } else {
        setAppliedCoupon(null)
        setCouponFeedback({
          type: 'error',
          message: json.error || 'Código no válido para esta estadía.',
        })
      }
    } catch {
      setCouponFeedback({ type: 'error', message: 'Error al verificar el código.' })
    } finally {
      setCouponLoading(false)
    }
  }

  function handleRemoveCoupon() {
    setAppliedCoupon(null)
    setCouponInput('')
    setCouponFeedback(null)
  }

  function formatCardInput(val: string) {
    const digits = val.replace(/\D/g, '').slice(0, 16)
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ')
  }

  function formatExpiryInput(val: string) {
    const digits = val.replace(/\D/g, '').slice(0, 4)
    if (digits.length >= 3) return `${digits.slice(0, 2)}/${digits.slice(2)}`
    return digits
  }

  async function handleInlineClientLogin(overrideEmail?: string, overridePass?: string) {
    const emailToUse = (overrideEmail ?? loginEmailInput).trim()
    const passToUse = (overridePass ?? loginPassInput).trim()
    if (!emailToUse || !passToUse) {
      setErrorMsg('Ingresa tu correo y contraseña de cliente.')
      return
    }
    setAuthLoading(true)
    setErrorMsg('')
    setAuthFeedback('')
    try {
      const res = await fetch('/api/v1/clientes/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'login',
          email: emailToUse,
          password: passToUse,
        }),
      })
      const data = await res.json()
      if (data.success && data.client) {
        saveClientSessionCookie(data.client)
        setLoggedClient(data.client)
        setBookingMode('cliente')
        setClientName(data.client.name)
        setClientEmail(data.client.email)
        setClientPhone(data.client.phone)
        setClientRut(data.client.rutOrPassport)
        if (data.client.vehiclePlate) setVehiclePlate(data.client.vehiclePlate)
        setAuthFeedback(`✅ Sesión iniciada como ${data.client.name}. Datos autocompletados.`)
      } else {
        setErrorMsg(data.error || 'No se pudo iniciar sesión.')
      }
    } finally {
      setAuthLoading(false)
    }
  }

  async function handleProceedToPayment(e: React.FormEvent) {
    e.preventDefault()
    if (!quote || quote.nightsCount <= 0) return
    setLoading(true)
    setErrorMsg('')

    try {
      // If user chose to register their client account during guest checkout or in register tab
      if (
        (bookingMode === 'invitado' && createAccountOnGuestBooking && guestNewAccountPassword.trim().length >= 4) ||
        (bookingMode === 'cliente' && !loggedClient && clientAuthTab === 'register' && guestNewAccountPassword.trim().length >= 4)
      ) {
        const regRes = await fetch('/api/v1/clientes/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'register',
            name: clientName,
            rutOrPassport: clientRut,
            email: clientEmail,
            phone: clientPhone,
            vehiclePlate: requiresParking ? vehiclePlate : undefined,
            password: guestNewAccountPassword,
          }),
        })
        const regData = await regRes.json()
        if (regData.success && regData.client) {
          saveClientSessionCookie(regData.client)
          setLoggedClient(regData.client)
        }
      }

      const res = await fetch('/api/v1/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomCategory: selectedRoom,
          checkInDate,
          checkOutDate,
          guestsCount,
          clientName,
          clientEmail,
          clientPhone,
          clientRut,
          requiresParking,
          vehiclesCount: requiresParking ? 1 : 0,
          vehiclePlates: requiresParking && vehiclePlate ? [vehiclePlate.trim().toUpperCase()] : [],
          specialRequests,
          source: 'web_online',
          couponCode: appliedCoupon?.code || undefined,
        }),
      })

      const data = await res.json()
      if (data.success && data.data) {
        setPendingBooking(data.data)
        setCardHolder(clientName.toUpperCase())
        setStep(3)
      } else {
        setErrorMsg(data.error || 'No fue posible crear la pre-reserva.')
      }
    } catch {
      setErrorMsg('Error de conexión con el servidor. Intenta nuevamente.')
    } finally {
      setLoading(false)
    }
  }

  async function handleProcessOnlinePayment(e: React.FormEvent) {
    e.preventDefault()
    if (!pendingBooking) return
    setErrorMsg('')

    if (gateway === 'webpay_tarjeta') {
      const cleanCard = cardNumber.replace(/\D/g, '')
      if (cleanCard.length < 13) {
        setErrorMsg('Ingresa los dígitos válidos de tu tarjeta débito o crédito.')
        return
      }
      if (cardExpiry.length < 4 || cardCvv.length < 3) {
        setErrorMsg('Completa fecha de vencimiento (MM/AA) y código CVV.')
        return
      }
    }

    setLoading(true)
    try {
      const res = await fetch('/api/v1/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId: pendingBooking.id,
          gateway,
          paymentMode,
          cardNumber,
          cardHolder: cardHolder || clientName,
          installments,
          transferReference: transferRef,
        }),
      })
      const data = await res.json()
      if (data.success && data.data) {
        setConfirmedBooking(data.data)
        setApprovedPayment(data.payment)
        setStep(4)
      } else {
        setErrorMsg(data.error || 'Pago rechazado. Verifica los datos e intenta nuevamente.')
      }
    } catch {
      setErrorMsg('Error comunicándose con la pasarela de pago.')
    } finally {
      setLoading(false)
    }
  }

  const todayStr = new Date().toISOString().split('T')[0]

  const whatsappReceiptUrl = useMemo(() => {
    if (!confirmedBooking) return ''
    const txt = encodeURIComponent(
      `Hola All Rent Hoteles, acabo de confirmar mi reserva online:\n\n` +
        `🏨 *Código:* ${confirmedBooking.id}\n` +
        `🛏️ *Habitación:* ${confirmedBooking.roomCategoryName}${confirmedBooking.assignedRoomNumber ? ` (Hab. ${confirmedBooking.assignedRoomNumber})` : ''}\n` +
        `📅 *Check-in (12:00):* ${confirmedBooking.checkInDate}\n` +
        `📅 *Check-out (12:00):* ${confirmedBooking.checkOutDate} (${confirmedBooking.nightsCount} noches)\n` +
        `💳 *Pagado Online:* ${formatCLP(confirmedBooking.amountPaid)} (${approvedPayment?.authorizationCode || 'Confirmado'})\n` +
        `👤 *Titular:* ${confirmedBooking.clientName}`
    )
    return `https://wa.me/56998651440?text=${txt}`
  }, [confirmedBooking, approvedPayment])

  return (
    <div className="min-h-screen bg-[#000000] text-white py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-4 mb-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-white/80 hover:text-[#B0E454] transition"
          >
            <Home className="w-4 h-4 text-[#B0E454]" /> Volver a All Rent Hoteles
          </Link>

          <div className="relative h-11 w-36">
            <Image
              src="/brand/logo-neon.png"
              alt="All Rent Hoteles"
              fill
              sizes="144px"
              className="object-contain object-right"
            />
          </div>
        </div>

        {/* Header + Dual Booking Mode Switcher (Invitado vs Cliente) */}
        <div className="mb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div>
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#B0E454]/15 border border-[#B0E454]/35 text-[#B0E454] text-xs font-extrabold uppercase tracking-wider mb-3">
              <Lock className="w-3.5 h-3.5" /> Reserva Online Oficial &amp; Pasarela de Pago Segura
            </div>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
              Reserva tu Estadía en <span className="text-[#B0E454]">Quintero</span>
            </h1>
            <p className="text-sm text-white/70 mt-1">
              Av. Bulnes 119, frente a la playa principal · Horario oficial:{' '}
              <strong className="text-white">Check-in 12:00 hrs a Check-out 12:00 hrs</strong>.
            </p>
          </div>

          {/* Top Dual Mode Selector Pill: Invitado vs Cliente */}
          <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-[#000000] border border-white/15 self-start lg:self-auto">
            <button
              type="button"
              onClick={() => setBookingMode('invitado')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition cursor-pointer ${
                bookingMode === 'invitado'
                  ? 'bg-[#B0E454] text-[#000000]'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" /> Modo Invitado
            </button>
            <button
              type="button"
              onClick={() => setBookingMode('cliente')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition cursor-pointer ${
                bookingMode === 'cliente'
                  ? 'bg-[#B0E454] text-[#000000]'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              {loggedClient ? `Cliente (${loggedClient.name.split(' ')[0]})` : 'Modo Cliente / Registro'}
            </button>
            <Link
              href="/registro?returnTo=reservar"
              className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-[11px] font-bold text-[#B0E454] hover:border-[#B0E454]"
            >
              Sección Registro →
            </Link>
          </div>
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-4 gap-2 sm:gap-4 mb-8">
          {[
            { n: 1, label: 'Habitación & Fechas' },
            { n: 2, label: 'Datos Huésped' },
            { n: 3, label: 'Pasarela de Pago' },
            { n: 4, label: 'Pase QR Confirmado' },
          ].map((s) => {
            const active = step === s.n
            const done = step > s.n
            return (
              <div
                key={s.n}
                className={`p-3 rounded-2xl border flex items-center gap-2.5 transition ${
                  active
                    ? 'bg-[#000000] border-[#B0E454] text-white'
                    : done
                    ? 'bg-[#000000] border-[#B0E454]/40 text-white/90'
                    : 'bg-[#000000] border-white/10 text-white/45'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full text-xs font-black flex items-center justify-center shrink-0 ${
                    active || done ? 'bg-[#B0E454] text-[#000000]' : 'bg-white/10 text-white/60'
                  }`}
                >
                  {done ? <Check className="w-4 h-4 stroke-[3]" /> : s.n}
                </span>
                <span className="text-xs font-bold hidden sm:inline truncate">{s.label}</span>
              </div>
            )
          })}
        </div>

        {errorMsg && (
          <div className="mb-6 p-4 rounded-2xl bg-red-950/60 border border-red-500/50 text-red-200 text-sm flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* STEP 1 & STEP 2 & STEP 3 WITH STICKY QUOTE SUMMARY */}
        {step < 4 && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-8">
              {/* STEP 1 */}
              {step === 1 && (
                <div className="bg-[#000000] border border-white/15 rounded-3xl p-6 sm:p-8 space-y-6">
                  <h2 className="text-xl font-black text-white">
                    1. Selecciona tus Fechas y Categoría de Habitación
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase text-white/70 mb-1.5">
                        Check-in (12:00 hrs)
                      </label>
                      <input
                        type="date"
                        min={todayStr}
                        value={checkInDate}
                        onChange={(e) => setCheckInDate(e.target.value)}
                        className="w-full bg-[#000000] border border-white/15 rounded-xl px-3.5 py-3 text-sm font-semibold text-white focus:border-[#B0E454] focus:outline-none [color-scheme:dark]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase text-white/70 mb-1.5">
                        Check-out (12:00 hrs)
                      </label>
                      <input
                        type="date"
                        min={checkInDate || todayStr}
                        value={checkOutDate}
                        onChange={(e) => setCheckOutDate(e.target.value)}
                        className="w-full bg-[#000000] border border-white/15 rounded-xl px-3.5 py-3 text-sm font-semibold text-white focus:border-[#B0E454] focus:outline-none [color-scheme:dark]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase text-white/70 mb-1.5">
                        Huéspedes
                      </label>
                      <select
                        value={guestsCount}
                        onChange={(e) => setGuestsCount(Number(e.target.value))}
                        className="w-full bg-[#000000] border border-white/15 rounded-xl px-3.5 py-3 text-sm font-semibold text-white focus:border-[#B0E454] focus:outline-none"
                      >
                        {[...Array(activeCategory.maxGuests)].map((_, i) => (
                          <option key={i + 1} value={i + 1}>
                            {i + 1} {i === 0 ? 'Huésped' : 'Huéspedes'}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {hasConflict && (
                    <div className="p-4 rounded-2xl bg-amber-950/60 border border-amber-500/40 text-amber-200 text-xs sm:text-sm flex items-center gap-3">
                      <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
                      <span>
                        Esta categoría se encuentra agotada en alguna de las fechas elegidas. Elige otra habitación o cambia el rango de fechas.
                      </span>
                    </div>
                  )}

                  {/* Room Selector Cards */}
                  <div className="space-y-3.5">
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#B0E454]">
                      Elige tu Habitación ({categories.length} Categorías Oficiales)
                    </label>

                    {categories.map((cat) => {
                      const selected = cat.slug === selectedRoom
                      return (
                        <div
                          key={cat.slug}
                          onClick={() => setSelectedRoom(cat.slug)}
                          className={`p-4 rounded-2xl border transition cursor-pointer flex flex-col sm:flex-row gap-4 items-center ${
                            selected
                              ? 'bg-[#000000] border-[#B0E454] shadow-[0_0_25px_rgba(176,228,84,0.12)]'
                              : 'bg-[#000000] border-white/12 hover:border-white/30'
                          }`}
                        >
                          <div className="relative w-full sm:w-32 h-24 rounded-xl overflow-hidden shrink-0">
                            <Image
                              src={cat.image}
                              alt={cat.name}
                              fill
                              sizes="128px"
                              className="object-cover"
                            />
                          </div>

                          <div className="flex-1 w-full">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h3 className="text-base font-extrabold text-white">{cat.name}</h3>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                  cat.bathroomType === 'privado_en_suite'
                                    ? 'bg-[#B0E454] text-[#000000]'
                                    : 'bg-white/10 text-white/85'
                                }`}
                              >
                                {cat.bathroomLabel}
                              </span>
                            </div>
                            <p className="text-xs text-white/65 mt-1">
                              {cat.bedConfig} · Máx. {cat.maxGuests}{' '}
                              {cat.maxGuests === 1 ? 'huésped' : 'huéspedes'}
                            </p>
                            <div className="mt-2 flex items-center justify-between">
                              <span className="text-xs text-white/55">
                                Estacionamiento gratis + Wi-Fi
                              </span>
                              <span className="text-lg font-black text-[#B0E454]">
                                {formatCLP(cat.pricePerNight)}{' '}
                                <span className="text-xs font-normal text-white/60">/ noche</span>
                              </span>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      disabled={!quote || quote.nightsCount <= 0 || hasConflict}
                      onClick={() => setStep(2)}
                      className="px-6 py-3.5 rounded-xl bg-[#B0E454] text-[#000000] font-black text-xs sm:text-sm uppercase tracking-wider inline-flex items-center gap-2 hover:bg-[#BEEB6B] disabled:opacity-40 transition cursor-pointer"
                    >
                      Continuar a Datos del Titular <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 2 */}
              {step === 2 && (
                <form
                  onSubmit={handleProceedToPayment}
                  className="bg-[#000000] border border-white/15 rounded-3xl p-6 sm:p-8 space-y-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-xl font-black text-white">
                      2. Modalidad de Reserva &amp; Datos del Huésped
                    </h2>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="text-xs font-bold text-white/70 hover:text-[#B0E454] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Cambiar habitación o fechas
                    </button>
                  </div>

                  {/* DUAL BOOKING MODE SELECTOR CARDS: INVITADO VS CLIENTE */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setBookingMode('invitado')}
                      className={`p-4 rounded-2xl border text-left transition cursor-pointer ${
                        bookingMode === 'invitado'
                          ? 'bg-[#090C07] border-[#B0E454] shadow-[0_0_20px_rgba(176,228,84,0.12)]'
                          : 'bg-[#000000] border-white/15 hover:border-white/30'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase text-[#B0E454] flex items-center gap-1.5">
                          <Users className="w-4 h-4" /> Reservar como Invitado
                        </span>
                        {bookingMode === 'invitado' && (
                          <span className="px-2 py-0.5 rounded-full bg-[#B0E454] text-[#000000] text-[10px] font-black">
                            ACTIVO
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-white/70 mt-1.5">
                        Reserva express sin necesidad de cuenta. Recibirás tu Código QR Único directamente en tu correo.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setBookingMode('cliente')}
                      className={`p-4 rounded-2xl border text-left transition cursor-pointer ${
                        bookingMode === 'cliente'
                          ? 'bg-[#090C07] border-[#B0E454] shadow-[0_0_20px_rgba(176,228,84,0.12)]'
                          : 'bg-[#000000] border-white/15 hover:border-white/30'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase text-[#B0E454] flex items-center gap-1.5">
                          <UserCheck className="w-4 h-4" /> Reservar como Cliente
                        </span>
                        {bookingMode === 'cliente' && (
                          <span className="px-2 py-0.5 rounded-full bg-[#B0E454] text-[#000000] text-[10px] font-black">
                            ACTIVO
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-white/70 mt-1.5">
                        Inicia sesión o regístrate para autocompletar tus datos, guardar tu patente y acumular tus Pases QR.
                      </p>
                    </button>
                  </div>

                  {/* IF MODO CLIENTE SELECTED: SHOW LOGGED CLIENT BANNER OR INLINE LOGIN/REGISTER */}
                  {bookingMode === 'cliente' && (
                    <div className="p-5 rounded-2xl bg-[#080A07] border border-[#B0E454]/45 space-y-4">
                      {loggedClient ? (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase text-[#B0E454]">
                              <CheckCircle2 className="w-4 h-4" /> Sesión de Cliente Activa
                            </span>
                            <p className="text-sm font-bold text-white">
                              {loggedClient.name} · <span className="text-white/70">{loggedClient.email}</span>
                            </p>
                            <p className="text-xs text-white/60">
                              Tus datos de cliente y matrícula fueron cargados automáticamente abajo.
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Link
                              href="/registro"
                              className="px-3 py-2 rounded-xl bg-white/5 border border-white/15 text-xs font-bold text-[#B0E454]"
                            >
                              Ver Mi Cuenta
                            </Link>
                            <button
                              type="button"
                              onClick={() => {
                                clearClientSessionCookie()
                                setLoggedClient(null)
                              }}
                              className="px-3 py-2 rounded-xl bg-white/5 border border-white/15 text-xs font-bold text-white/70 hover:text-red-400 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <LogOut className="w-3.5 h-3.5" /> Salir
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => setClientAuthTab('login')}
                                className={`px-3.5 py-1.5 rounded-xl text-xs font-black uppercase cursor-pointer ${
                                  clientAuthTab === 'login'
                                    ? 'bg-[#B0E454] text-[#000000]'
                                    : 'bg-white/5 text-white/70'
                                }`}
                              >
                                <LogIn className="w-3.5 h-3.5 inline mr-1" /> Ya tengo Cuenta
                              </button>
                              <button
                                type="button"
                                onClick={() => setClientAuthTab('register')}
                                className={`px-3.5 py-1.5 rounded-xl text-xs font-black uppercase cursor-pointer ${
                                  clientAuthTab === 'register'
                                    ? 'bg-[#B0E454] text-[#000000]'
                                    : 'bg-white/5 text-white/70'
                                }`}
                              >
                                <UserPlus className="w-3.5 h-3.5 inline mr-1" /> Crear Cuenta Aquí
                              </button>
                            </div>

                            <Link
                              href="/registro?returnTo=reservar"
                              className="text-xs font-bold text-[#B0E454] hover:underline"
                            >
                              Abrir Sección Registro Completa →
                            </Link>
                          </div>

                          {clientAuthTab === 'login' ? (
                            <div className="space-y-3">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                <input
                                  type="email"
                                  value={loginEmailInput}
                                  onChange={(e) => setLoginEmailInput(e.target.value)}
                                  placeholder="Correo de cliente..."
                                  className="bg-[#000000] border border-white/20 rounded-xl px-3.5 py-2.5 text-xs text-white"
                                />
                                <input
                                  type="password"
                                  value={loginPassInput}
                                  onChange={(e) => setLoginPassInput(e.target.value)}
                                  placeholder="Contraseña..."
                                  className="bg-[#000000] border border-white/20 rounded-xl px-3.5 py-2.5 text-xs text-white"
                                />
                                <button
                                  type="button"
                                  disabled={authLoading}
                                  onClick={() => handleInlineClientLogin()}
                                  className="py-2.5 px-4 rounded-xl bg-[#B0E454] text-[#000000] font-black text-xs uppercase cursor-pointer"
                                >
                                  {authLoading ? 'Ingresando...' : 'Cargar Mis Datos'}
                                </button>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-white/60">
                                <span>Probar cuenta cliente demo:</span>
                                <button
                                  type="button"
                                  onClick={() => handleInlineClientLogin('v.contreras@gmail.com', '123456')}
                                  className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-[#B0E454] font-mono cursor-pointer"
                                >
                                  Valentina (v.contreras@gmail.com)
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-2">
                              <p className="text-xs text-white/75">
                                Completa tus datos abajo y define tu contraseña aquí para que tu <strong>Cuenta de Cliente</strong> quede registrada automáticamente al continuar al pago:
                              </p>
                              <input
                                type="password"
                                value={guestNewAccountPassword}
                                onChange={(e) => setGuestNewAccountPassword(e.target.value)}
                                placeholder="Crea tu contraseña de cliente (mín. 4 caracteres) *"
                                className="w-full sm:w-80 bg-[#000000] border border-[#B0E454]/50 rounded-xl px-3.5 py-2.5 text-xs text-white"
                              />
                            </div>
                          )}

                          {authFeedback && (
                            <p className="text-xs font-bold text-[#B0E454]">{authFeedback}</p>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase text-white/75 mb-1">
                        Nombre y Apellido *
                      </label>
                      <input
                        type="text"
                        required
                        value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        placeholder="Ej: Valentina Contreras"
                        className="w-full bg-[#000000] border border-white/15 rounded-xl px-3.5 py-3 text-sm text-white focus:border-[#B0E454] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase text-white/75 mb-1">
                        RUT o Pasaporte *
                      </label>
                      <input
                        type="text"
                        required
                        value={clientRut}
                        onChange={(e) => setClientRut(e.target.value)}
                        placeholder="Ej: 18.492.103-4"
                        className="w-full bg-[#000000] border border-white/15 rounded-xl px-3.5 py-3 text-sm text-white focus:border-[#B0E454] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase text-white/75 mb-1">
                        Correo Electrónico (Comprobante) *
                      </label>
                      <input
                        type="email"
                        required
                        value={clientEmail}
                        onChange={(e) => setClientEmail(e.target.value)}
                        placeholder="tu@correo.cl"
                        className="w-full bg-[#000000] border border-white/15 rounded-xl px-3.5 py-3 text-sm text-white focus:border-[#B0E454] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase text-white/75 mb-1">
                        Teléfono / WhatsApp *
                      </label>
                      <input
                        type="tel"
                        required
                        value={clientPhone}
                        onChange={(e) => setClientPhone(e.target.value)}
                        placeholder="+56 9 9876 5432"
                        className="w-full bg-[#000000] border border-white/15 rounded-xl px-3.5 py-3 text-sm text-white focus:border-[#B0E454] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Free Parking Section */}
                  <div className="p-4 rounded-2xl bg-[#000000] border border-white/12 space-y-3">
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="flex items-center gap-2.5 text-sm font-bold text-white">
                        <Car className="w-5 h-5 text-[#B0E454]" />
                        Solicitar Estacionamiento Interior Gratuito
                      </span>
                      <input
                        type="checkbox"
                        checked={requiresParking}
                        onChange={(e) => setRequiresParking(e.target.checked)}
                        className="w-5 h-5 accent-[#B0E454]"
                      />
                    </label>
                    {requiresParking && (
                      <div>
                        <label className="block text-xs text-white/65 mb-1">
                          Patente del Vehículo (Opcional — puedes registrarla después en el Check-in QR)
                        </label>
                        <input
                          type="text"
                          value={vehiclePlate}
                          onChange={(e) => setVehiclePlate(e.target.value.toUpperCase())}
                          placeholder="Ej: PBYR-94"
                          className="w-full sm:w-64 bg-[#000000] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm font-bold uppercase text-white focus:border-[#B0E454] focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-white/75 mb-1">
                      Comentarios o Hora Estimada de Llegada (Desde las 12:00)
                    </label>
                    <textarea
                      rows={2}
                      value={specialRequests}
                      onChange={(e) => setSpecialRequests(e.target.value)}
                      placeholder="Ej: Llegaremos cerca de las 13:00 hrs..."
                      className="w-full bg-[#000000] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-[#B0E454] focus:outline-none"
                    />
                  </div>

                  {/* Option in Guest Mode to also create a Client Account in 1 click */}
                  {bookingMode === 'invitado' && !loggedClient && (
                    <div className="p-4 rounded-2xl bg-[#080A07] border border-[#B0E454]/35 space-y-3">
                      <label className="flex items-center justify-between cursor-pointer">
                        <span className="flex items-center gap-2 text-xs sm:text-sm font-bold text-white">
                          <UserPlus className="w-4 h-4 text-[#B0E454]" />
                          Crear también mi Cuenta de Cliente gratis con estos datos
                        </span>
                        <input
                          type="checkbox"
                          checked={createAccountOnGuestBooking}
                          onChange={(e) => setCreateAccountOnGuestBooking(e.target.checked)}
                          className="w-4 h-4 accent-[#B0E454]"
                        />
                      </label>
                      {createAccountOnGuestBooking && (
                        <div>
                          <label className="block text-xs text-white/70 mb-1">
                            Elige una contraseña para tu nueva Cuenta de Cliente *
                          </label>
                          <input
                            type="password"
                            required={createAccountOnGuestBooking}
                            minLength={4}
                            value={guestNewAccountPassword}
                            onChange={(e) => setGuestNewAccountPassword(e.target.value)}
                            placeholder="Mínimo 4 caracteres"
                            className="w-full sm:w-72 bg-[#000000] border border-white/20 rounded-xl px-3.5 py-2.5 text-xs text-white focus:border-[#B0E454] focus:outline-none"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <div className="pt-2 flex items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="px-5 py-3 rounded-xl border border-white/15 text-xs font-bold text-white/80 hover:text-white cursor-pointer"
                    >
                      Volver
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="px-6 py-3.5 rounded-xl bg-[#B0E454] text-[#000000] font-black text-xs sm:text-sm uppercase tracking-wider inline-flex items-center gap-2 hover:bg-[#BEEB6B] transition cursor-pointer disabled:opacity-50"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" /> Creando Reserva...
                        </>
                      ) : (
                        <>
                          Ir a Pasarela de Pago Online <CreditCard className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 3: ONLINE PAYMENT GATEWAY */}
              {step === 3 && pendingBooking && (
                <form
                  onSubmit={handleProcessOnlinePayment}
                  className="bg-[#000000] border border-[#B0E454]/40 rounded-3xl p-6 sm:p-8 space-y-6 shadow-[0_20px_60px_rgba(0,0,0,0.85)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-white/10">
                    <div>
                      <span className="text-xs font-extrabold uppercase text-[#B0E454]">
                        Pre-Reserva #{pendingBooking.id} · Hab. {pendingBooking.assignedRoomNumber || 'Asignada'}
                      </span>
                      <h2 className="text-xl sm:text-2xl font-black text-white">
                        3. Pasarela de Pago Online
                      </h2>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#000000] border border-white/15 text-xs font-semibold text-white/80">
                      <ShieldCheck className="w-4 h-4 text-[#B0E454]" /> Cifrado TLS 256-bit
                    </span>
                  </div>

                  {/* Choose 100% vs 50% Deposit */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-white/70 mb-2">
                      Modalidad de Pago
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setPaymentMode('full_100')}
                        className={`p-4 rounded-2xl border text-left transition cursor-pointer ${
                          paymentMode === 'full_100'
                            ? 'bg-[#000000] border-[#B0E454]'
                            : 'bg-[#000000] border-white/15'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold uppercase text-[#B0E454]">
                            Pago Total (100%)
                          </span>
                          <Sparkles className="w-4 h-4 text-[#B0E454]" />
                        </div>
                        <p className="text-xl font-black text-white mt-1">
                          {formatCLP(pendingBooking.totalAmount)}
                        </p>
                        <p className="text-[11px] text-white/65 mt-0.5">
                          Check-in express sin cobros al llegar
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentMode('deposit_50')}
                        className={`p-4 rounded-2xl border text-left transition cursor-pointer ${
                          paymentMode === 'deposit_50'
                            ? 'bg-[#000000] border-[#B0E454]'
                            : 'bg-[#000000] border-white/15'
                        }`}
                      >
                        <span className="text-xs font-extrabold uppercase text-white/80">
                          Abono Reserva (50%)
                        </span>
                        <p className="text-xl font-black text-white mt-1">
                          {formatCLP(pendingBooking.depositRequired)}
                        </p>
                        <p className="text-[11px] text-white/65 mt-0.5">
                          Saldo restante ({formatCLP(pendingBooking.totalAmount - pendingBooking.depositRequired)}) en recepción 12:00
                        </p>
                      </button>
                    </div>
                  </div>

                  {/* Gateway Method Tabs */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-white/70 mb-2">
                      Medio de Pago
                    </label>
                    <div className="grid grid-cols-3 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setGateway('webpay_tarjeta')}
                        className={`p-3 rounded-xl border text-xs font-extrabold flex flex-col items-center gap-1.5 cursor-pointer transition ${
                          gateway === 'webpay_tarjeta'
                            ? 'bg-[#B0E454] text-[#000000] border-[#B0E454]'
                            : 'bg-[#000000] text-white border-white/15'
                        }`}
                      >
                        <CreditCard className="w-5 h-5" />
                        Webpay / Tarjetas
                      </button>

                      <button
                        type="button"
                        onClick={() => setGateway('mercadopago')}
                        className={`p-3 rounded-xl border text-xs font-extrabold flex flex-col items-center gap-1.5 cursor-pointer transition ${
                          gateway === 'mercadopago'
                            ? 'bg-[#B0E454] text-[#000000] border-[#B0E454]'
                            : 'bg-[#000000] text-white border-white/15'
                        }`}
                      >
                        <Wallet className="w-5 h-5" />
                        Mercado Pago
                      </button>

                      <button
                        type="button"
                        onClick={() => setGateway('transferencia')}
                        className={`p-3 rounded-xl border text-xs font-extrabold flex flex-col items-center gap-1.5 cursor-pointer transition ${
                          gateway === 'transferencia'
                            ? 'bg-[#B0E454] text-[#000000] border-[#B0E454]'
                            : 'bg-[#000000] text-white border-white/15'
                        }`}
                      >
                        <Landmark className="w-5 h-5" />
                        Transferencia
                      </button>
                    </div>
                  </div>

                  {/* Card Form */}
                  {gateway === 'webpay_tarjeta' && (
                    <div className="p-5 rounded-2xl bg-[#000000] border border-white/15 space-y-4">
                      <div className="flex items-center justify-between text-xs text-white/70">
                        <span className="font-bold text-white">
                          Tarjetas Redcompra Débito, Visa, Mastercard
                        </span>
                        <span className="text-[#B0E454] font-semibold">Webpay Plus</span>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-white/70 mb-1">
                          Número de Tarjeta
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          required
                          value={cardNumber}
                          onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                          placeholder="4532 8810 4421 4242"
                          className="w-full bg-[#000000] border border-white/15 rounded-xl px-4 py-3 text-base font-mono tracking-widest text-white focus:border-[#B0E454] focus:outline-none"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-white/70 mb-1">
                            Vencimiento
                          </label>
                          <input
                            type="text"
                            required
                            value={cardExpiry}
                            onChange={(e) => setCardExpiry(formatExpiryInput(e.target.value))}
                            placeholder="08/29"
                            className="w-full bg-[#000000] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm font-mono text-white focus:border-[#B0E454] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-white/70 mb-1">
                            CVV
                          </label>
                          <input
                            type="password"
                            maxLength={4}
                            required
                            value={cardCvv}
                            onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, ''))}
                            placeholder="123"
                            className="w-full bg-[#000000] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm font-mono text-white focus:border-[#B0E454] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-white/70 mb-1">
                            Cuotas
                          </label>
                          <select
                            value={installments}
                            onChange={(e) => setInstallments(Number(e.target.value))}
                            className="w-full bg-[#000000] border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white focus:border-[#B0E454] focus:outline-none"
                          >
                            <option value={1}>Débito / 1 cuota</option>
                            <option value={3}>3 cuotas sin interés</option>
                            <option value={6}>6 cuotas</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-white/70 mb-1">
                          Nombre en la Tarjeta
                        </label>
                        <input
                          type="text"
                          required
                          value={cardHolder}
                          onChange={(e) => setCardHolder(e.target.value.toUpperCase())}
                          className="w-full bg-[#000000] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm uppercase text-white focus:border-[#B0E454] focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {gateway === 'mercadopago' && (
                    <div className="p-5 rounded-2xl bg-[#000000] border border-white/15 space-y-2">
                      <p className="text-sm font-bold text-white">
                        Pago Instantáneo con Cuenta Mercado Pago o Dinero en Cuenta
                      </p>
                      <p className="text-xs text-white/70">
                        Al hacer clic en pagar se autorizará el cargo de{' '}
                        <strong className="text-[#B0E454]">
                          {formatCLP(
                            paymentMode === 'full_100'
                              ? pendingBooking.totalAmount
                              : pendingBooking.depositRequired
                          )}
                        </strong>{' '}
                        y recibirás tu código QR al instante.
                      </p>
                    </div>
                  )}

                  {gateway === 'transferencia' && (
                    <div className="p-5 rounded-2xl bg-[#000000] border border-white/15 space-y-3 text-xs sm:text-sm">
                      <p className="font-extrabold text-[#B0E454] uppercase text-xs">
                        Datos Bancarios Oficiales All Rent Hoteles
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-white/85">
                        <p>
                          <strong>Titular:</strong> All Rent Hoteles SpA
                        </p>
                        <p>
                          <strong>RUT:</strong> 77.492.810-K
                        </p>
                        <p>
                          <strong>Banco:</strong> Banco de Chile / Estado
                        </p>
                        <p>
                          <strong>Cuenta:</strong> 00-194-88421-09
                        </p>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-white/70 mb-1">
                          N° de Comprobante / Operación Bancaria *
                        </label>
                        <input
                          type="text"
                          required
                          value={transferRef}
                          onChange={(e) => setTransferRef(e.target.value)}
                          placeholder="Ej: TRF-0094821"
                          className="w-full bg-[#000000] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-[#B0E454] focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-4 px-6 rounded-2xl bg-[#B0E454] text-[#000000] font-black text-sm sm:text-base uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-[#BEEB6B] shadow-[0_0_30px_rgba(176,228,84,0.4)] transition cursor-pointer disabled:opacity-50"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" /> Procesando Pago Seguro...
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4 stroke-[2.5]" />
                        Pagar Ahora{' '}
                        {formatCLP(
                          paymentMode === 'full_100'
                            ? pendingBooking.totalAmount
                            : pendingBooking.depositRequired
                        )}{' '}
                        y Confirmar Habitación
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>

            {/* RIGHT SUMMARY SIDEBAR */}
            <aside className="lg:col-span-4 bg-[#000000] border border-white/15 rounded-3xl overflow-hidden sticky top-24">
              <div className="relative h-44">
                <Image
                  src={activeCategory.image}
                  alt={activeCategory.name}
                  fill
                  sizes="400px"
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#000000] via-transparent to-transparent" />
                <span className="absolute bottom-3 left-4 px-3 py-1 rounded-full bg-[#B0E454] text-[#000000] text-xs font-black uppercase">
                  {activeCategory.bathroomLabel}
                </span>
              </div>

              <div className="p-6 space-y-4">
                <div>
                  <h3 className="text-lg font-black text-white">{activeCategory.name}</h3>
                  <p className="text-xs text-white/65">Av. Bulnes 119, Frente a Playa Quintero</p>
                </div>

                <div className="space-y-2 text-xs border-y border-white/10 py-3.5 text-white/85">
                  <div className="flex justify-between">
                    <span className="inline-flex items-center gap-1.5 text-white/65">
                      <Calendar className="w-3.5 h-3.5 text-[#B0E454]" /> Check-in (12:00)
                    </span>
                    <strong>{checkInDate || '—'}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="inline-flex items-center gap-1.5 text-white/65">
                      <Calendar className="w-3.5 h-3.5 text-[#B0E454]" /> Check-out (12:00)
                    </span>
                    <strong>{checkOutDate || '—'}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="inline-flex items-center gap-1.5 text-white/65">
                      <Users className="w-3.5 h-3.5 text-[#B0E454]" /> Huéspedes
                    </span>
                    <strong>{guestsCount}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="inline-flex items-center gap-1.5 text-white/65">
                      <Clock className="w-3.5 h-3.5 text-[#B0E454]" /> Noches
                    </span>
                    <strong>{quote?.nightsCount || 0}</strong>
                  </div>
                </div>

                {quote && (
                  <div className="space-y-3 pt-2">
                    {/* Coupon Form Box */}
                    <div className="pt-2 border-t border-white/10">
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-[11px] font-bold uppercase text-white/70 inline-flex items-center gap-1">
                          <Tag className="w-3.5 h-3.5 text-[#B0E454]" /> ¿Código de Descuento?
                        </label>
                        {appliedCoupon && (
                          <button
                            type="button"
                            onClick={handleRemoveCoupon}
                            className="text-[10px] text-red-400 hover:text-red-300 underline cursor-pointer"
                          >
                            Quitar cupón
                          </button>
                        )}
                      </div>

                      {!appliedCoupon ? (
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={couponInput}
                            onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault()
                                handleApplyCoupon()
                              }
                            }}
                            placeholder="Ej: VERANO2026"
                            className="flex-1 bg-[#000000] border border-white/20 rounded-xl px-3 py-1.5 text-xs text-white uppercase font-bold tracking-wider placeholder:normal-case placeholder:font-normal placeholder:text-white/35 focus:border-[#B0E454] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleApplyCoupon()}
                            disabled={couponLoading || !couponInput.trim()}
                            className="px-3.5 py-1.5 bg-[#B0E454] text-[#000000] rounded-xl text-xs font-black uppercase tracking-wider hover:bg-[#BEEB6B] disabled:opacity-40 cursor-pointer"
                          >
                            {couponLoading ? '...' : 'Aplicar'}
                          </button>
                        </div>
                      ) : (
                        <div className="p-2.5 rounded-xl bg-[#B0E454]/10 border border-[#B0E454]/40 flex items-center justify-between">
                          <div className="space-y-0.5">
                            <span className="text-xs font-black text-[#B0E454] uppercase tracking-wider block">
                              ✓ {appliedCoupon.code}
                            </span>
                            <span className="text-[10px] text-white/70 block">
                              {appliedCoupon.description}
                            </span>
                          </div>
                          <span className="text-xs font-black text-[#B0E454]">
                            -{formatCLP(effectiveDiscount)}
                          </span>
                        </div>
                      )}

                      {couponFeedback && (
                        <p
                          className={`mt-1.5 text-[11px] font-semibold ${
                            couponFeedback.type === 'success' ? 'text-[#B0E454]' : 'text-red-400'
                          }`}
                        >
                          {couponFeedback.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-white/10">
                      <div className="flex justify-between text-xs text-white/70">
                        <span>
                          {formatCLP(quote.ratePerNight)} × {quote.nightsCount}{' '}
                          {quote.nightsCount === 1 ? 'noche' : 'noches'}
                        </span>
                        <span>{formatCLP(quote.totalAmount)}</span>
                      </div>

                      {appliedCoupon && effectiveDiscount > 0 && (
                        <div className="flex justify-between text-xs font-bold text-[#B0E454]">
                          <span>Descuento ({appliedCoupon.code})</span>
                          <span>-{formatCLP(effectiveDiscount)}</span>
                        </div>
                      )}

                      <div className="flex justify-between text-xs text-white/70">
                        <span>Estacionamiento Interior</span>
                        <span className="text-[#B0E454] font-bold">GRATIS</span>
                      </div>

                      <div className="flex justify-between items-baseline pt-2 border-t border-white/10">
                        <span className="text-sm font-extrabold text-white">Total Estadía</span>
                        <div className="text-right">
                          {appliedCoupon && effectiveDiscount > 0 && (
                            <span className="text-xs line-through text-white/40 block">
                              {formatCLP(quote.totalAmount)}
                            </span>
                          )}
                          <span className="text-2xl font-black text-[#B0E454]">
                            {formatCLP(effectiveTotal)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </aside>
          </div>
        )}

        {/* STEP 4: CONFIRMED BOARDING PASS & QR */}
        {step === 4 && confirmedBooking && (
          <div className="max-w-3xl mx-auto bg-[#000000] border-2 border-[#B0E454] rounded-3xl p-6 sm:p-10 shadow-[0_0_60px_rgba(176,228,84,0.18)] space-y-6">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pb-6 border-b border-white/10">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-[#B0E454] text-[#000000] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-8 h-8 stroke-[2.5]" />
                </div>
                <div>
                  <span className="text-xs font-black uppercase tracking-widest text-[#B0E454]">
                    ¡Pago Aprobado & Reserva Confirmada!
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-black text-white">
                    Código: {confirmedBooking.id}
                  </h2>
                </div>
              </div>

              {confirmedBooking.assignedRoomNumber && (
                <div className="px-4 py-2 rounded-2xl bg-[#000000] border border-[#B0E454]/50 text-center">
                  <span className="text-[10px] uppercase text-white/60 block">Unidad Asignada</span>
                  <strong className="text-lg font-black text-[#B0E454]">
                    Hab. {confirmedBooking.assignedRoomNumber}
                  </strong>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-7 space-y-3 text-sm">
                <div className="flex justify-between py-2 border-b border-white/10">
                  <span className="text-white/65">Titular</span>
                  <strong className="text-white">{confirmedBooking.clientName}</strong>
                </div>
                <div className="flex justify-between py-2 border-b border-white/10">
                  <span className="text-white/65">Categoría</span>
                  <strong className="text-white">{confirmedBooking.roomCategoryName}</strong>
                </div>
                <div className="flex justify-between py-2 border-b border-white/10">
                  <span className="text-white/65">Check-in (12:00 hrs)</span>
                  <strong className="text-white">{confirmedBooking.checkInDate}</strong>
                </div>
                <div className="flex justify-between py-2 border-b border-white/10">
                  <span className="text-white/65">Check-out (12:00 hrs)</span>
                  <strong className="text-white">{confirmedBooking.checkOutDate}</strong>
                </div>
                {confirmedBooking.couponCode && (
                  <div className="flex justify-between py-2 border-b border-white/10 text-[#B0E454]">
                    <span>Cupón Aplicado</span>
                    <strong>{confirmedBooking.couponCode} (-{formatCLP(confirmedBooking.couponDiscountAmount || 0)})</strong>
                  </div>
                )}
                <div className="flex justify-between py-2 border-b border-white/10">
                  <span className="text-white/65">Autorización Pasarela</span>
                  <strong className="text-[#B0E454]">
                    {approvedPayment?.authorizationCode || 'APROBADO'}
                  </strong>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-white/65">Monto Pagado Online</span>
                  <strong className="text-xl font-black text-[#B0E454]">
                    {formatCLP(confirmedBooking.amountPaid)}
                  </strong>
                </div>
              </div>

              {/* QR Pass */}
              <div className="md:col-span-5 flex flex-col items-center justify-center p-5 rounded-2xl bg-white text-[#000000]">
                {qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt={`QR Reserva ${confirmedBooking.id}`}
                    className="w-44 h-44 object-contain"
                  />
                )}
                <p className="mt-2 text-xs font-black uppercase tracking-wider text-[#000000]">
                  Pase QR Único Check-in / Check-out
                </p>
                {confirmedBooking.qrToken && (
                  <code className="mt-1 px-2 py-0.5 rounded bg-neutral-100 text-[10px] font-mono text-neutral-800 break-all text-center">
                    {confirmedBooking.qrToken}
                  </code>
                )}
                <p className="text-[11px] text-neutral-600 text-center mt-1">
                  Correo con QR y normas enviado a <strong>{confirmedBooking.clientEmail}</strong>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4">
              <Link
                href={`/mi-reserva?codigo=${confirmedBooking.id}`}
                className="py-3.5 px-5 rounded-xl bg-[#B0E454] text-[#000000] font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-[#BEEB6B] transition"
              >
                <QrCode className="w-4 h-4" /> Completar Check-in Digital & Patente
              </Link>
              <a
                href={whatsappReceiptUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="py-3.5 px-5 rounded-xl border border-white/20 bg-white/5 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 hover:border-[#B0E454] hover:text-[#B0E454] transition"
              >
                <MessageCircle className="w-4 h-4 text-[#B0E454]" /> Enviar Voucher a Recepción por WhatsApp
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default function ReservarPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#000000] text-white flex items-center justify-center">
          Cargando motor de reservas...
        </div>
      }
    >
      <ReservarContent />
    </Suspense>
  )
}
