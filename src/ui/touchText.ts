/** Hints of the missions name keys; on a touch screen they have to name the buttons. */
const TOUCH: Record<string, string> = {
  'WASD ile yürü, Shift ile koş': 'Çubukla yürü, sonuna kadar itince koş',
  'Arabanın yanında F ile bin': 'Arabanın yanında beliren düğmeye dokun',
  'W gaz, S fren, A/D direksiyon': 'Yukarı ok gaz, kare fren, öteki yanda direksiyon',
  'Yol haritada çizili: M ile bak': 'Yol haritada çizili: sağ üstteki düğmeyle bak',
  'F ile araçtan in': 'Dur ve “in” düğmesine dokun',
  'Vapur yanaşınca iskelede F ile bin': 'Vapur yanaşınca iskelede beliren düğmeyle bin',
  'Durakta açık kapıda F ile bin, Tünel’de F ile in': 'Durakta açık kapıda beliren düğmeyle bin, Tünel’de yine onunla in',
};
export const touchText = (s: string): string => TOUCH[s] ?? s;
