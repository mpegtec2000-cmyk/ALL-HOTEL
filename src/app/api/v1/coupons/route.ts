import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET() {
  await db.hydrate()
  const coupons = db.getCoupons()
  return NextResponse.json({ success: true, data: coupons })
}

export async function POST(request: Request) {
  try {
    await db.hydrate()
    const body = await request.json()

    if (!body.code || !body.discountValue) {
      return NextResponse.json(
        { success: false, error: 'Código y valor de descuento son requeridos.' },
        { status: 400 }
      )
    }

    const created = db.createCoupon({
      code: body.code,
      description: body.description || `Descuento ${body.code}`,
      discountType: body.discountType === 'fixed_amount' ? 'fixed_amount' : 'percentage',
      discountValue: Number(body.discountValue) || 0,
      minNights: body.minNights ? Number(body.minNights) : undefined,
      minAmount: body.minAmount ? Number(body.minAmount) : undefined,
      validFrom: body.validFrom || undefined,
      validUntil: body.validUntil || undefined,
      maxUses: body.maxUses ? Number(body.maxUses) : undefined,
      isActive: body.isActive !== false,
    })

    await db.persist()

    return NextResponse.json({ success: true, data: created }, { status: 201 })
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Error al crear cupón de descuento.' },
      { status: 400 }
    )
  }
}
