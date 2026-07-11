import Link from 'next/link';
import styles from './page.module.css';

export default function HomePage() {
  return (
    <main className={styles.hero}>
      <div className={styles.card}>
        <p className={styles.kicker}>Universal graph modeling</p>
        <h1 className={styles.title}>GraphForge</h1>
        <p className={styles.lede}>
          One engine, many graph types — flowcharts, state machines, network and cloud
          architecture — with real-time collaboration on a precise, tactile canvas.
        </p>
        <div className={styles.actions}>
          <Link className={styles.primary} href="/register">
            Get started
          </Link>
          <Link className={styles.secondary} href="/editor">
            Try the demo canvas
          </Link>
        </div>
        <p className={styles.note}>
          Already have an account? <Link className={styles.inlineLink} href="/login">Sign in</Link>
        </p>
      </div>
    </main>
  );
}
