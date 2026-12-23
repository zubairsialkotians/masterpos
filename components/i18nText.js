import React from 'react';
import { Text as RNText, TextInput as RNTextInput } from 'react-native';
import { t, lang, isRTL, dirIcon } from '../services/i18n';
import { urduStyle } from '../services/urduFont';

/*
  Text and TextInput for the whole app: in Urdu every string they show is passed through t() (services/i18n.js).
  English: they are exactly React Native's own (no extra work).
  Screens import { Text, TextInput } from here instead of 'react-native'.
*/
const prim = (c) => typeof c === 'string' || typeof c === 'number';
function tr(children) {
  if (typeof children === 'string') return t(children);
  if (Array.isArray(children)) {
    // {n} items → ["3", " items"]: try the joined text first ("3 items"), else each piece
    if (children.length > 1 && children.every((c) => prim(c) || c == null || c === false)) {
      const joined = children.filter((c) => prim(c)).join('');
      const whole = t(joined);
      if (whole !== joined) return whole;
    }
    return children.map((c) => (typeof c === 'string' ? t(c) : c));
  }
  return children;
}

const plain = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.map(plain).join('') : prim(c) ? String(c) : '');
export const Text = lang !== 'ur' ? RNText : React.forwardRef(function Text(props, ref) {
  const children = tr(props.children);
  const font = urduStyle(plain(children), props.style);
  return <RNText ref={ref} {...props} style={font ? [props.style, font] : props.style}>{children}</RNText>;
});

export const TextInput = lang !== 'ur' ? RNTextInput : React.forwardRef(function TextInput(props, ref) {
  const placeholder = typeof props.placeholder === 'string' ? t(props.placeholder) : props.placeholder;
  // Urdu typed in, or an Urdu placeholder: the Urdu font (without a line height, which breaks one-line boxes)
  const font = urduStyle(String(props.value || '') || placeholder, props.style);
  const style = font ? [props.style, { fontFamily: font.fontFamily }] : props.style;
  return <RNTextInput ref={ref} {...props} placeholder={placeholder} style={style} />;
});

// Toast messages (react-native-toast-message draws its own text): translate what is shown
if (lang === 'ur') {
  // eslint-disable-next-line global-require
  const Toast = require('react-native-toast-message').default;
  if (Toast && !Toast.__urdu) {
    const show = Toast.show.bind(Toast);
    Toast.show = (o = {}) => show({ ...o, text1: t(o.text1), text2: t(o.text2) });
    Toast.__urdu = true;
  }
}

// Right-to-left: icons that point a way (back arrow, chevrons) are mirrored everywhere
if (isRTL) {
  // eslint-disable-next-line global-require
  const { Ionicons } = require('@expo/vector-icons');
  const proto = Ionicons && Ionicons.prototype;
  if (proto && proto.render && !proto.__rtl) {
    const render = proto.render;
    proto.render = function renderMirrored() {
      const p = this.props;
      const name = dirIcon(p.name);
      if (name === p.name) return render.call(this);
      this.props = { ...p, name };
      try { return render.call(this); } finally { this.props = p; }
    };
    proto.__rtl = true;
  }
}
