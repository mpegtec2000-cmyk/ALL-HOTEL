import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET() {
  await db.hydrate()
  return NextResponse.json({
    success: true,
    data: db.getClients(),
  })
}
