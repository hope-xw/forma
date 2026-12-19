const home = {
  light: new URL("./brand/home-light.svg", import.meta.url).href,
  dark: new URL("./brand/home-dark.svg", import.meta.url).href,
};
const editor = {
  light: new URL("./brand/editor-light.svg", import.meta.url).href,
  dark: new URL("./brand/editor-dark.svg", import.meta.url).href,
};
const mark = {
  light: new URL("./brand/light-20.svg", import.meta.url).href,
  dark: new URL("./brand/dark-20.svg", import.meta.url).href,
};

export function FormaLogo({
  placement,
  theme,
}: {
  placement: "home" | "editor";
  theme: "light" | "dark";
}) {
  const inSidebar = placement === "home";
  return (
    <picture>
      <source
        media={inSidebar ? "(650px < width <= 900px)" : "(max-width: 620px)"}
        srcSet={inSidebar ? editor[theme] : mark[theme]}
      />
      <img
        className={inSidebar ? "wh-mark" : "brand-mark"}
        src={inSidebar ? home[theme] : editor[theme]}
        alt="Forma"
        draggable={false}
      />
    </picture>
  );
}
