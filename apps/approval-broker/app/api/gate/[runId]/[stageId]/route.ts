import { NextResponse, type NextRequest } from 'next/server'
import { createConductorClient, signalGateDecision } from '@conductor/scheduler'

export const runtime = 'nodejs'

interface RouteContext {
  params: { runId: string; stageId: string }
}

interface DecisionBody {
  action?: 'approve' | 'reject'
  reason?: string
  approvedBy?: string
}

export async function POST(req: NextRequest, { params }: RouteContext): Promise<NextResponse> {
  let body: DecisionBody
  try {
    body = (await req.json()) as DecisionBody
  } catch {
    return NextResponse.json({ error: 'invalid JSON body' }, { status: 400 })
  }

  if (body.action !== 'approve' && body.action !== 'reject') {
    return NextResponse.json(
      { error: 'action must be "approve" or "reject"' },
      { status: 400 },
    )
  }

  try {
    const client = await createConductorClient()
    await signalGateDecision(client, params.runId, params.stageId, {
      action: body.action,
      ...(body.reason ? { reason: body.reason } : {}),
      ...(body.approvedBy ? { approvedBy: body.approvedBy } : {}),
    })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}
