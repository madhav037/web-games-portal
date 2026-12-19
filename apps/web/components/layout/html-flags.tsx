import { signedInKey } from '../../lib/account';
import { consentAskScript } from '../../lib/consent';
import { ga4MeasurementId } from '../../lib/ga4';
import { recentGamesFlag } from '../../lib/recent-games';

const signedInScript = `try{if(localStorage.getItem(${JSON.stringify(signedInKey)}))document.documentElement.dataset.signedIn=""}catch(e){}`;

export function RecentGamesFlag() {
  return <script dangerouslySetInnerHTML={{ __html: recentGamesFlag.script }} />;
}

export function SignedInFlag() {
  return <script dangerouslySetInnerHTML={{ __html: signedInScript }} />;
}

export function ConsentFlag() {
  return ga4MeasurementId ? (
    <script dangerouslySetInnerHTML={{ __html: consentAskScript }} />
  ) : null;
}
