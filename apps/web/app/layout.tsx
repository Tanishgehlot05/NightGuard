import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@xyflow/react/dist/style.css';
import './style.css';

export const metadata: Metadata = {
  title: 'NightGuard · Release console',
  description: 'Every night, rehearse tomorrow’s release against yesterday’s failures.',
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
