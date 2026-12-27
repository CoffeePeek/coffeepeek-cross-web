import { Link } from 'react-router-dom';
import type { DetailedCoffeeShop } from '../../api/coffeeshop';
import AppInstallButton from '../mobile-app/AppInstallButton';
import PageHead from '../PageHead';

/** The café's check-in QR opened without the app. Only the app checks in, so opening this page records no visit. */
export default function ShopCheckInQr({ shop, shopPath }: { shop: DetailedCoffeeShop; shopPath: string }) {
  return <main className="px-5 pb-16 pt-4 sm:pt-10">
    <PageHead gear={['cappuccino', 'portafilter']} title="Отметь кофе в приложении"
      lead={<>Кофейня <strong className="normal-case text-text">{shop.name}</strong></>}>
      <AppInstallButton placement="check_in_qr" className="site-button mt-2">Установить coffeepeek</AppInstallButton>
      <p className="site-lead">После установки отсканируй QR ещё раз: откроется чекин этой кофейни.</p>
      <Link to={shopPath} className="site-button is-quiet">О кофейне</Link>
    </PageHead>
  </main>;
}
