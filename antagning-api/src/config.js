// Alla inställningar kommer från Function Appens appinställningar (miljövariabler).
// Inga hemligheter finns här: backend loggar in med en hanterad identitet.

function krav(namn) {
  const v = process.env[namn];
  if (!v) throw new Error(`Appinställningen ${namn} saknas`);
  return v;
}

export const config = {
  // ALT:s Microsoft 365 (där SharePoint och brevlådan finns)
  get tenantId() { return krav('TENANT_ID'); },
  get backendAppId() { return krav('BACKEND_APP_ID'); },
  get miClientId() { return krav('MI_CLIENT_ID'); },
  // Byt SharePoint-webbplats genom att ändra bara den här inställningen
  get spSiteId() { return krav('SP_SITE_ID'); },
  // Webbplatsen Hemsida (hemsidans innehåll). Utan egen inställning används SP_SITE_ID.
  get spWebbSiteId() { return process.env.SP_WEBB_SITE_ID || krav('SP_SITE_ID'); },
  // Key Vault med Instagram-nyckeln (hemligheten ig-token)
  get keyVaultUrl() { return krav('KEY_VAULT_URL'); },
  get avsandare() { return process.env.MAIL_FROM || 'antagning@altutbildning.se'; },

  // Inloggning för sökande (Entra External ID)
  get ciamTenantId() { return krav('CIAM_TENANT_ID'); },
  get ciamClientId() { return krav('CIAM_CLIENT_ID'); },

  // "sharepoint" i drift, "minne" för lokala tester
  get lagring() { return process.env.LAGRING || 'sharepoint'; },

  maxFilstorlek: 10 * 1024 * 1024,
  maxFilerPerAnsokan: 20,
};
