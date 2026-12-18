jest.mock('../src/api/core/httpClient', () => ({httpClient: {get: jest.fn()}}));
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ShopPhotoSources } from '../src/components/shops/ShopPhotoSources';

it('marks only receipt-backed assets from the selected shop and retains the ordinary gallery', () => {
  const client = new QueryClient();
  const receipt = {assetId:'asset-1',source:'yandex_maps',batchId:'test-batch',position:1,displayEligible:false,endedAtUtc:null};
  client.setQueryData(['admin-shop-photo-imports','one'], [receipt]);
  client.setQueryData(['admin-shop-photo-imports','two'], []);
  const render = (shopId: string) => renderToStaticMarkup(createElement(QueryClientProvider, {client},
    createElement(ShopPhotoSources, {shopId,active:true,children:createElement('p',null,'ordinary-gallery')})));
  const one = render('one');
  expect(one).toContain('ordinary-gallery');
  expect(one).toContain('test-batch');
  expect(one).toContain('asset-1');
  expect(one).toContain('Не допущено к показу');
  expect(one).toMatch(/<span[^>]*>Яндекс Карты<\/span>/);
  const two = render('two');
  expect(two).not.toContain('asset-1');
  expect(two).not.toMatch(/<span[^>]*>Яндекс Карты<\/span>/);
  expect(two).toContain('нет импортированных фото');
  expect(render('unknown')).not.toContain('нет импортированных фото');
  client.clear();
});
