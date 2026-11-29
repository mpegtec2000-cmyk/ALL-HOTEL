import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function POST(request: Request) {
  try {
    await db.hydrate()
    const body = await request.json()
    const { code = '', nightsCount = 1, subtotalAmount = 0 } = body

    if (!code || !String(code).trim()) {
      return NextResponse.json(
        { success: false, valid: false, error: 'Ingresa un código de descuento.' },
        { status: 400 }
      )
    }

    const result = db.validateCoupon({
      code: String(code),
      nightsCount: Number(nightsCount) || 1,
      subtotalAmount: Number(subtotalAmount) || 0,
    })

    if (!result.valid) {
      return NextResponse.json(
        {
          success: false,
          valid: false,
          error: result.error || 'Código no válido.',
          discountAmount: 0,
          finalTotal: subtotalAmount,
        },
        { status: 200 }
      )
    }

    return NextResponse.json({
      success: true,
      valid: true,
      coupon: {
        id: result.coupon?.id,
        code: result.coupon?.code,
        description: result.coupon?.description,
        discountType: result.coupon?.discountType,
        discountValue: result.coupon?.discountValue,
      },
      discountAmount: result.discountAmount,
      finalTotal: result.finalTotal,
    })
  } catch (error: any) {
    return NextResponse.json(
      { success: false, valid: false, error: error?.message || 'Error validando código.' },
      { status: 500 }
    )
  }
}
