import Link from 'next/link';
import { ArrowLeft, Radio } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="shell page-container">
      <div className="empty-state">
        <Radio size={34} />
        <p className="eyebrow">SIGNAL NOT FOUND / 404</p>
        <h1>This broadcast is off the air.</h1>
        <p>The page may have moved, or the content is no longer published.</p>
        <Link href="/" className="button button-accent"><ArrowLeft size={17} /> Return home</Link>
      </div>
    </div>
  );
}
