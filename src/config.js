import 'dotenv/config';

function required(name) {
  const v = process.env[name];
  if (!v || !v.trim()) {
    throw new Error(`Missing required env var: ${name}. Copy .env.example to .env and fill it in.`);
  }
  return v.trim();
}

export const config = {
  ado: {
    org: required('ADO_ORG'),
    project: required('ADO_PROJECT'),
    sprint: required('ADO_SPRINT'),
    pat: required('ADO_PAT'),
    get baseUrl() {
      return `https://dev.azure.com/${this.org}`;
    },
  },
  smtp: {
    user: required('GMAIL_USER'),
    appPassword: required('GMAIL_APP_PASSWORD'),
  },
  mail: {
    from: required('MAIL_FROM'),
    to: required('MAIL_TO')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  },
};
