import { signedInKey } from '../../lib/account';
import { askForConsent } from '../../lib/consent';
import { consentAskScript } from '../../lib/consent-flag';
import { recentGamesFlag } from '../../lib/recent-games';

const signedInScript = `try{if(localStorage.getItem(${JSON.stringify(signedInKey)}))document.documentElement.dataset.signedIn=""}catch(e){}`;

export function RecentGamesFlag() {
  return <script dangerouslySetInnerHTML={{ __html: recentGamesFlag.script }} />;
}

export function SignedInFlag() {
  return <script dangerouslySetInnerHTML={{ __html: signedInScript }} />;
}

export function ConsentFlag() {
  return askForConsent ? <script dangerouslySetInnerHTML={{ __html: consentAskScript }} /> : null;
}
