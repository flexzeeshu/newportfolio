/*
 * Responsive image sources. Each original stays as the largest candidate;
 * the smaller variants (same crop, resized) let a phone or a 1x laptop decode
 * a 0.5–5 MB bitmap instead of a 12–13 MB one for the same on-screen size.
 */
import product from "../assets/c314dff86913a468ac7cecdb702b315300774c94.webp";
import product600 from "../assets/c314dff86913-600.webp";
import ux from "../assets/1f3e386a526d23fc84625a112358fd435c6e91b4.webp";
import ux600 from "../assets/1f3e386a526d-600.webp";
import brand from "../assets/ebf77fc580b09f4bb0a5b434aea87438d7e208b3.webp";
import brand600 from "../assets/ebf77fc580b0-600.webp";
import brand800 from "../assets/ebf77fc580b0-800.webp";
import brand1200 from "../assets/ebf77fc580b0-1200.webp";
import brand1400 from "../assets/ebf77fc580b0-1400.webp";
import growth from "../assets/08fc2c4c6e1503541f2242105753c9f936ba26d4.webp";
import growth600 from "../assets/08fc2c4c6e15-600.webp";
import bytkey from "../assets/a87e59cc7ec05396f0f1079d3c1da3a62bdbedd0.webp";
import bytkey800 from "../assets/a87e59cc7ec0-800.webp";
import bytkey1400 from "../assets/a87e59cc7ec0-1400.webp";
import voxworks from "../assets/12cf10e45690a6830056c6ac9bc0307186b6c1b3.webp";
import voxworks800 from "../assets/12cf10e45690-800.webp";
import voxworks1400 from "../assets/12cf10e45690-1400.webp";
import citea from "../assets/d55c1d4457396a957770c2d5963a4b4046ca9521.webp";
import citea800 from "../assets/d55c1d445739-800.webp";
import citea1400 from "../assets/d55c1d445739-1400.webp";

export type Media = { src: string; srcSet: string };

const set = (pairs: [string, number][]) => pairs.map(([u, w]) => `${u} ${w}w`).join(", ");

export const EXPERTISE_MEDIA: Media[] = [
  { src: product, srcSet: set([[product600, 600], [product, 948]]) },
  { src: ux, srcSet: set([[ux600, 600], [ux, 1185]]) },
  { src: brand1200, srcSet: set([[brand600, 600], [brand1200, 1200]]) },
  { src: growth, srcSet: set([[growth600, 600], [growth, 1185]]) },
];

export const WORK_MEDIA: Media[] = [
  { src: bytkey, srcSet: set([[bytkey800, 800], [bytkey1400, 1400], [bytkey, 2000]]) },
  { src: voxworks, srcSet: set([[voxworks800, 800], [voxworks1400, 1400], [voxworks, 2000]]) },
  { src: citea, srcSet: set([[citea800, 800], [citea1400, 1400], [citea, 2000]]) },
  { src: brand, srcSet: set([[brand800, 800], [brand1400, 1400], [brand, 2000]]) },
];
