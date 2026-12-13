import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, RefreshControl, StyleSheet, useWindowDimensions, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SearchBar, Loading, ErrorBox, Empty } from './ui';
import { ProductCard, ProductImage } from './shop';
import { usePaged, useLoad } from './useData';
import { api } from '../services/api';
import { useCatalogueStatus } from './MenuSync';
import { catTree, mainOf, SubCategoryChips } from './CategoryFilter';
import { useCart } from './CartContext';
import { addProductToOrder } from './scan';
import { money, perUnit } from '../services/format';
import { colors } from '../theme';

// Cards a row by screen: 3 on phones, 5 on tablets, 7 on laptops / desktop
const colsFor = (screenW) => (screenW >= 1100 ? 7 : screenW >= 600 ? 5 : 3);

/*
  The shop's items: search, categories and the product grid. Used by the shop screen and, on tablets,
  when changing the items of an order already placed.
  header({ showCategory }): extra content above the search (banners, notices)
  onProductPress(p): tap on a card; onNamePress(p): tap on the name (staff: opens the product page); onSizes(p): "Choose size" on items with sizes
*/
// catStyle: the app's own category look { wrap, img, text, active, activeText } (optional)
export function Catalogue({ width, header, onProductPress, onNamePress, onSizes, onRefresh, bottomPadding = 30, maxWidth = 2000, catStyle = {} }) {
  const [category, setCategory] = useState(0);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const { width: screenW } = useWindowDimensions();
  const cart = useCart();

  // Search after typing stops
  useEffect(() => { const t = setTimeout(() => setQ(search.trim()), 350); return () => clearTimeout(t); }, [search]);

  // Menu saved on this device / synced / cleared: show that copy (or the live one) straight away
  const menu = useCatalogueStatus();
  const menuVersion = `${menu.saved}|${menu.synced_at}`;
  const cats = useLoad(() => api.categories().then((r) => r.categories), [menuVersion]);
  const p = usePaged((page) => api.products({ page, category_id: category, search: q }), 'products', [category, q, menuVersion]);

  // Suggestions while typing: items by name or item code (SKU), tap / Enter adds one to the order
  const [sugg, setSugg] = useState([]);
  const [focused, setFocused] = useState(false);
  const [hi, setHi] = useState(0);
  useEffect(() => {
    const term = search.trim();
    if (!term) { setSugg([]); return undefined; }
    let live = true;
    const t = setTimeout(() => {
      api.products({ search: term, per_page: 8 })
        .then((r) => { if (live) { setSugg(r.products || []); setHi(0); } })
        .catch(() => { if (live) setSugg([]); });
    }, 150);
    return () => { live = false; clearTimeout(t); };
  }, [search, menuVersion]);
  const showSugg = focused && !!search.trim() && sugg.length > 0;
  const pick = (x) => {
    if (!x) return;
    addProductToOrder(cart, x, onSizes || ((it) => onProductPress?.(it)));
    setSearch(''); setQ(''); setSugg([]);
  };
  const onKey = (e) => {
    const k = e.nativeEvent?.key;
    if (!showSugg) return;
    if (k === 'ArrowDown') { e.preventDefault?.(); setHi((h) => Math.min(h + 1, sugg.length - 1)); }
    else if (k === 'ArrowUp') { e.preventDefault?.(); setHi((h) => Math.max(h - 1, 0)); }
    else if (k === 'Escape') setSugg([]);
  };

  const gridW = Math.min(width, maxWidth);
  const cols = colsFor(screenW);
  const pad = cols >= 5 ? 10 : 12;
  const gap = 8;
  const cardW = (gridW - pad * 2 - gap * (cols - 1)) / cols;
  const showCategory = (id) => { setSearch(''); setQ(''); setCategory(id); };
  // Main categories in the picture row; the chosen one's sub-categories as chips under it
  const mains = catTree(cats.data || []);
  const activeMain = mainOf(cats.data || [], category);

  // Banners, notices… (scroll away)
  const top = <View>{header?.({ showCategory, contentWidth: gridW - pad * 2 })}</View>;
  // Search, categories and sub-categories: stick to the top once scrolled to
  const bar = (
    <View style={[st.bar, { marginHorizontal: -pad, paddingHorizontal: pad }]}>
      <SearchBar value={search} onChangeText={setSearch} placeholder="Search by name or item code (SKU)"
        onFocus={() => setFocused(true)} onBlur={() => setTimeout(() => setFocused(false), 200)}
        onKeyPress={onKey} onSubmitEditing={() => showSugg && pick(sugg[hi])} blurOnSubmit={false} testID="catalogue-search" />
      {showSugg && (
        <View style={st.sugg} testID="search-suggestions">
          {sugg.map((x, i) => {
            const size1 = x.sizes?.length === 1 ? x.sizes[0] : null;
            const price = x.sizes?.length > 1 ? `from ${money(x.price)}` : size1 ? money(size1.price) : perUnit(x.price, x.unit);
            const inCart = cart.qtyOf(x.id);
            return (
              <TouchableOpacity key={x.id} style={[st.suggRow, i === hi && st.suggRowOn, i > 0 && st.suggLine]} onPress={() => pick(x)}
                {...(Platform.OS === 'web' ? { onMouseEnter: () => setHi(i) } : {})} testID={`sugg-${x.id}`}>
                <ProductImage uri={x.image} style={st.suggImg} iconSize={16} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={st.suggName} numberOfLines={1}>{x.name}</Text>
                  <Text style={st.suggSub} numberOfLines={1}>
                    {[x.sku ? `SKU ${x.sku}` : '', !x.in_stock && !cart.returning ? 'Out of stock' : '', inCart ? `${inCart} in order` : ''].filter(Boolean).join(' · ') || ' '}
                  </Text>
                </View>
                <Text style={st.suggPrice}>{price}</Text>
                <Ionicons name={x.sizes?.length > 1 ? 'resize-outline' : 'add-circle'} size={22} color={colors.primary} />
              </TouchableOpacity>
            );
          })}
        </View>
      )}
      {mains.length > 0 && (
        <FlatList
          horizontal
          data={[{ id: 0, name: 'All' }, ...mains]}
          keyExtractor={(c) => String(c.id)}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 10, paddingBottom: 12 }}
          renderItem={({ item: c }) => {
            const active = activeMain === c.id;
            return (
              <TouchableOpacity style={st.cat} onPress={() => setCategory(c.id)} testID={`cat-${c.id}`}>
                <View style={[st.catImgWrap, catStyle.wrap, active && { borderColor: catStyle.active || colors.primary }]}>
                  {c.id === 0
                    ? <View style={[st.catImg, catStyle.img, { backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }]}><Ionicons name="grid" size={24} color={colors.primary} /></View>
                    : <ProductImage uri={c.image} style={[st.catImg, catStyle.img]} iconSize={22} />}
                </View>
                <Text style={[st.catText, catStyle.text, active && { color: catStyle.active || colors.primary }, active && catStyle.activeText]} numberOfLines={1}>{c.name}</Text>
              </TouchableOpacity>
            );
          }}
        />
      )}
      <SubCategoryChips cats={cats.data || []} value={category} onChange={setCategory} />
      {!!q && <Text style={{ color: colors.muted, marginBottom: 8 }}>Results for “{q}”</Text>}
    </View>
  );

  // One list: [banners, sticky bar, rows of `cols` cards] so the bar can stick (stickyHeaderIndices = [1])
  const rows = [];
  for (let i = 0; i < p.items.length; i += cols) rows.push({ k: `row-${p.items[i].id}`, items: p.items.slice(i, i + cols) });
  const data = [{ k: 'top' }, { k: 'bar' }, ...(rows.length ? rows : [{ k: 'empty' }])];

  return (
    <FlatList
      style={{ flex: 1 }}
      data={data}
      keyExtractor={(x) => x.k}
      stickyHeaderIndices={[1]}
      contentContainerStyle={{ padding: pad, paddingBottom: bottomPadding, maxWidth, width: '100%', alignSelf: 'center' }}
      keyboardShouldPersistTaps="handled"
      renderItem={({ item }) => {
        if (item.k === 'top') return top;
        if (item.k === 'bar') return bar;
        if (item.k === 'empty') {
          return p.loading ? <Loading /> : p.error ? <ErrorBox message={p.error} onRetry={p.reload} /> : <Empty icon="basket-outline" text={q ? 'No products match your search' : 'No products yet'} />;
        }
        return (
          <View style={{ flexDirection: 'row', gap }}>
            {item.items.map((x) => <ProductCard key={x.id} p={x} width={cardW} onSizes={onSizes} onNamePress={onNamePress} onPress={() => onProductPress?.(x)} />)}
          </View>
        );
      }}
      onEndReached={p.loadMore}
      onEndReachedThreshold={0.4}
      ListFooterComponent={p.loadingMore ? <Loading /> : null}
      refreshControl={<RefreshControl refreshing={p.refreshing} onRefresh={() => { p.refresh(); cats.reload(); onRefresh?.(); }} tintColor={colors.primary} />}
    />
  );
}

const st = StyleSheet.create({
  // The sticky search / categories bar: page background so the items scroll under it
  bar: { backgroundColor: colors.background, paddingTop: 8, zIndex: 2 },
  sugg: {
    backgroundColor: colors.surface, borderRadius: 14, marginTop: -4, marginBottom: 10, borderWidth: 1, borderColor: colors.border, overflow: 'hidden',
    shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6,
  },
  suggRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingVertical: 7 },
  suggRowOn: { backgroundColor: colors.primarySoft },
  suggLine: { borderTopWidth: 1, borderTopColor: colors.border },
  suggImg: { width: 36, height: 36, borderRadius: 8 },
  suggName: { fontWeight: '800', color: colors.text, fontSize: 14 },
  suggSub: { color: colors.muted, fontSize: 12 },
  suggPrice: { fontWeight: '800', color: colors.primary, fontSize: 13 },
  cat: { width: 72, alignItems: 'center' },
  catImgWrap: { borderRadius: 20, borderWidth: 2, borderColor: 'transparent', padding: 2 },
  catImg: { width: 60, height: 60, borderRadius: 16 },
  catText: { fontSize: 12, fontWeight: '700', color: colors.text, marginTop: 4 },
});
