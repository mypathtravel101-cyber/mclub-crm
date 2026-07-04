import { db } from '@/lib/db';
import { signToken } from '@/lib/auth';
import { NextResponse } from 'next/server';

export async function GET() {
  try {
    const user = await db.user.findUnique({ where: { email: 'admin@mclub.com' } });
    if (!user) {
      return NextResponse.json({ error: 'Admin user not found' }, { status: 404 });
    }
    const token = signToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
    });
    return NextResponse.json({ token });
  } catch (error) {
    console.error('Auto-token error:', error);
    return NextResponse.json({ error: 'Failed to generate token' }, { status: 500 });
  }
}