import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await db.hydrate()
    const { id } = await context.params
    const updates = await request.json()

    const updated = db.updateCoupon(id, updates)
    if (!updated) {
      return NextResponse.json(
        { success: false, error: 'Cupón no encontrado.' },
        { status: 404 }
      )
    }

    await db.persist()

    return NextResponse.json({ success: true, data: updated })
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Error actualizando cupón.' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await db.hydrate()
    const { id } = await context.params
    const ok = db.deleteCoupon(id)
    if (!ok) {
      return NextResponse.json(
        { success: false, error: 'Cupón no encontrado o ya eliminado.' },
        { status: 404 }
      )
    }

    await db.persist()

    return NextResponse.json({ success: true, message: 'Cupón eliminado exitosamente.' })
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Error eliminando cupón.' },
      { status: 500 }
    )
  }
}
