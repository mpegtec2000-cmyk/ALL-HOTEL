import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { computeHotelQuote } from '@/lib/pricing'
import { BookingSource, PaymentMethod, RoomCategorySlug } from '@/types/saas'

export async function GET() {
  await db.hydrate()
  const bookings = db.getBookings()
  return NextResponse.json({ success: true, data: bookings })
}

export async function POST(request: Request) {
  try {
    await db.hydrate()
    const body = await request.json()
    const {
      roomCategory,
      assignedRoomNumber,
      checkInDate,
      checkOutDate,
      guestsCount = 2,
      clientName,
      clientEmail,
      clientPhone,
      clientRut,
      vehiclesCount = 0,
      vehiclePlates = [],
      requiresParking = false,
      specialRequests = '',
      source = 'web_online',
      markAsPaidFull = false,
      initialPaymentMode,
      paymentMethod = 'efectivo_recepcion',
      externalCode,
    } = body as {
      roomCategory: RoomCategorySlug
      assignedRoomNumber?: string
      checkInDate: string
      checkOutDate: string
      guestsCount?: number
      clientName: string
      clientEmail: string
      clientPhone: string
      clientRut?: string
      vehiclesCount?: number
      vehiclePlates?: string[]
      requiresParking?: boolean
      specialRequests?: string
      source?: BookingSource
      markAsPaidFull?: boolean
      initialPaymentMode?: 'full_100' | 'deposit_50' | 'unpaid_0'
      paymentMethod?: PaymentMethod
      externalCode?: string
    }

    if (!roomCategory || !checkInDate || !checkOutDate || !clientName || !clientEmail || !clientPhone) {
      return NextResponse.json(
        { success: false, error: 'Faltan campos obligatorios para generar la reserva.' },
        { status: 400 }
      )
    }

    const categories = db.getRoomCategories()
    const quote = computeHotelQuote({
      roomCategory,
      checkInDate,
      checkOutDate,
      customCategories: categories,
    })

    if (!quote || quote.nightsCount <= 0) {
      return NextResponse.json(
        { success: false, error: 'Las fechas seleccionadas no son válidas.' },
        { status: 400 }
      )
    }

    const availableRoom =
      assignedRoomNumber ||
      db.findAvailableRoomNumber(roomCategory, checkInDate, checkOutDate)

    if (!availableRoom) {
      return NextResponse.json(
        {
          success: false,
          error: `No quedan habitaciones disponibles en ${quote.roomCategory.name} para esas fechas. Por favor elige otra habitación o rango.`,
        },
        { status: 409 }
      )
    }

    let finalTotalAmount = quote.totalAmount
    let finalDepositAmount = quote.deposit50Amount
    let couponDiscountAmount = 0
    let appliedCouponCode: string | undefined = undefined

    if (body.couponCode && String(body.couponCode).trim()) {
      const couponRes = db.validateCoupon({
        code: String(body.couponCode),
        nightsCount: quote.nightsCount,
        subtotalAmount: quote.totalAmount,
      })
      if (couponRes.valid && couponRes.coupon) {
        appliedCouponCode = couponRes.coupon.code
        couponDiscountAmount = couponRes.discountAmount
        finalTotalAmount = couponRes.finalTotal
        finalDepositAmount = Math.round(couponRes.finalTotal * 0.5)
        db.incrementCouponUsage(couponRes.coupon.code)
      }
    }

    const effectiveMode =
      initialPaymentMode ||
      (markAsPaidFull || source === 'recepcion_directa' ? 'full_100' : 'unpaid_0')

    const initialAmountPaid =
      effectiveMode === 'full_100'
        ? finalTotalAmount
        : effectiveMode === 'deposit_50'
        ? finalDepositAmount
        : 0

    const initialPaymentStatus =
      effectiveMode === 'full_100'
        ? 'paid_full'
        : effectiveMode === 'deposit_50'
        ? 'deposit_paid'
        : 'unpaid'

    const created = db.createBooking({
      source,
      externalCode: externalCode?.trim() || undefined,
      roomCategory,
      roomCategoryName: quote.roomCategory.name,
      assignedRoomNumber: availableRoom,
      clientName: clientName.trim(),
      clientEmail: clientEmail.trim(),
      clientPhone: clientPhone.trim(),
      clientRut: clientRut?.trim(),
      checkInDate,
      checkOutDate,
      nightsCount: quote.nightsCount,
      guestsCount: Math.min(quote.roomCategory.maxGuests, Math.max(1, Number(guestsCount))),
      ratePerNight: quote.ratePerNight,
      totalAmount: finalTotalAmount,
      originalTotalAmount: couponDiscountAmount > 0 ? quote.totalAmount : undefined,
      couponCode: appliedCouponCode,
      couponDiscountAmount: couponDiscountAmount > 0 ? couponDiscountAmount : undefined,
      depositRequired: finalDepositAmount,
      amountPaid: initialAmountPaid,
      paymentStatus: initialPaymentStatus,
      paymentMethod: initialAmountPaid > 0 ? paymentMethod : undefined,
      paidAt: initialAmountPaid > 0 ? new Date().toISOString() : undefined,
      status: source === 'recepcion_directa' || initialAmountPaid > 0 ? 'confirmed' : 'pending_payment',
      vehiclesCount,
      vehiclePlates,
      requiresParking,
      specialRequests,
    })

    await db.persist()

    if (created.status === 'confirmed' && created.clientEmail && created.clientEmail.includes('@')) {
      db.resendBookingConfirmationEmail(created.id).catch(() => {})
    }

    return NextResponse.json({ success: true, data: created }, { status: 201 })
  } catch (error) {
    console.error('Error creating booking:', error)
    return NextResponse.json(
      { success: false, error: 'Error interno al procesar la reserva.' },
      { status: 500 }
    )
  }
}
