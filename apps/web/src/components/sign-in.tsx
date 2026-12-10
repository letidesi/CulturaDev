'use client';

import { Button } from 'antd';
import Link from 'next/link';
import { useApp } from './providers';

export function SignIn() {
  const { text } = useApp();

  return (
    <div className="login-layout">
      <section className="login-intro" aria-labelledby="home-title">
        <div>
          <h1 id="home-title">{text.homeTitle}</h1>
          <p>{text.homeDescription}</p>
        </div>
      </section>
      <section className="sign-in-panel" aria-labelledby="sign-in-title">
        <h2 id="sign-in-title">{text.loginTitle}</h2>
        <p>{text.loginDescription}</p>
        <Button type="primary" size="large" block href="/api/auth/oidc/start">
          {text.signIn}
        </Button>
        <Link className="resume-link" href="/workspace">
          {text.resume}
        </Link>
      </section>
    </div>
  );
}
