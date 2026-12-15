import { useLocation } from "react-router-dom";
import { useEffect } from "react";
import { t } from "@/i18n";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error(
      "404 Error: User attempted to access non-existent route:",
      location.pathname
    );
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-5">
      <div className="text-center">
        <h1 className="text-4xl font-bold mb-4">404</h1>
        <p className="text-xl text-muted-foreground mb-4">{t("notFound.text")}</p>
        <a href="/" className="font-semibold text-primary underline-offset-4 hover:underline">
          {t("notFound.home")}
        </a>
      </div>
    </div>
  );
};

export default NotFound;
