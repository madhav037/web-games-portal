import { installScript } from '../../lib/install-offer';

export function InstallScript() {
  return <script dangerouslySetInnerHTML={{ __html: installScript }} />;
}
