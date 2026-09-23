/**
 * E2E replay fixture — supplementary.
 *
 * The "find restaurants" stream from the official React shell's built-in mock
 * mode, vendored from (read-only reference, Apache-2.0, Google LLC):
 *   C:/Users/Jason/Documents/github/a2ui/samples/client/react/shell/src/mock/restaurantMessages.ts
 * (`createRestaurantListMessages`).
 *
 * Kept as a TS module (not JSON) because the source is a TS function. Unlike
 * the 4 official `examples/0.9/*.json` recordings it carries a 5-restaurant
 * New York data set and Markdown `infoLink` values ("[More Info](url)") —
 * screen coverage the JSON fixtures do not include.
 */

import type {A2uiMessage} from '@a2ui/web_core/v0_9';

const restaurantData = [
  {
    name: "Xi'an Famous Foods",
    detail: 'Spicy and savory hand-pulled noodles.',
    imageUrl: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=400',
    rating: '★★★★☆',
    infoLink: '[More Info](https://www.xianfoods.com/)',
    address: '81 St Marks Pl, New York, NY 10003',
  },
  {
    name: 'Han Dynasty',
    detail: 'Authentic Szechuan cuisine.',
    imageUrl: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=400',
    rating: '★★★★☆',
    infoLink: '[More Info](https://www.handynasty.net/)',
    address: '90 3rd Ave, New York, NY 10003',
  },
  {
    name: 'RedFarm',
    detail: 'Modern Chinese with a farm-to-table approach.',
    imageUrl: 'https://images.unsplash.com/photo-1563245372-f21724e3856d?w=400',
    rating: '★★★★☆',
    infoLink: '[More Info](https://www.redfarmnyc.com/)',
    address: '529 Hudson St, New York, NY 10014',
  },
  {
    name: 'Mott 32',
    detail: 'Upscale Cantonese dining.',
    imageUrl: 'https://images.unsplash.com/photo-1552566626-52f8b828add9?w=400',
    rating: '★★★★★',
    infoLink: '[More Info](https://mott32.com/newyork/)',
    address: '111 W 57th St, New York, NY 10019',
  },
  {
    name: 'Hwa Yuan Szechuan',
    detail: 'Famous for its cold noodles with sesame sauce.',
    imageUrl: 'https://images.unsplash.com/photo-1555126634-323283e090fa?w=400',
    rating: '★★★★☆',
    infoLink: '[More Info](https://hwayuannyc.com/)',
    address: '40 E Broadway, New York, NY 10002',
  },
];

/** The shell mock's 5-restaurant list stream (createSurface → components → data). */
export const restaurantListShellMock: A2uiMessage[] = [
  {
    version: 'v0.9',
    createSurface: {
      surfaceId: 'default',
      catalogId: 'https://a2ui.org/specification/v0_9/catalogs/basic/catalog.json',
      theme: {primaryColor: '#FF0000', font: 'Roboto'},
    },
  },
  {
    version: 'v0.9',
    updateComponents: {
      surfaceId: 'default',
      components: [
        {id: 'root', component: 'Column', children: ['title-heading', 'item-list']},
        {id: 'title-heading', component: 'Text', variant: 'h1', text: {path: '/title'}},
        {
          id: 'item-list',
          component: 'List',
          direction: 'vertical',
          children: {componentId: 'item-card-template', path: '/items'},
        },
        {id: 'item-card-template', component: 'Card', child: 'card-layout'},
        {id: 'card-layout', component: 'Row', children: ['template-image', 'card-details']},
        {id: 'template-image', component: 'Image', url: {path: 'imageUrl'}, weight: 1},
        {
          id: 'card-details',
          component: 'Column',
          children: [
            'template-name',
            'template-rating',
            'template-detail',
            'template-link',
            'template-book-button',
          ],
          weight: 2,
        },
        {id: 'template-name', component: 'Text', variant: 'h3', text: {path: 'name'}},
        {id: 'template-rating', component: 'Text', text: {path: 'rating'}},
        {id: 'template-detail', component: 'Text', text: {path: 'detail'}},
        {id: 'template-link', component: 'Text', text: {path: 'infoLink'}},
        {
          id: 'template-book-button',
          component: 'Button',
          child: 'book-now-text',
          variant: 'primary',
          action: {
            event: {
              name: 'book_restaurant',
              context: {
                restaurantName: {path: 'name'},
                imageUrl: {path: 'imageUrl'},
                address: {path: 'address'},
              },
            },
          },
        },
        {id: 'book-now-text', component: 'Text', text: 'Book Now'},
      ],
    },
  },
  {
    version: 'v0.9',
    updateDataModel: {
      surfaceId: 'default',
      path: '/',
      value: {
        title: 'Top 5 Chinese Restaurants in New York',
        items: restaurantData.map(restaurant => ({
          name: restaurant.name,
          rating: restaurant.rating,
          detail: restaurant.detail,
          infoLink: restaurant.infoLink,
          imageUrl: restaurant.imageUrl,
          address: restaurant.address,
        })),
      },
    },
  },
] as unknown as A2uiMessage[];
