package br.com.ck.codeck.config;

import br.com.ck.codeck.identity.AuthInterceptor;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.resource.PathResourceResolver;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

@Configuration
public class WebConfig implements WebMvcConfigurer {
    private final AuthInterceptor authInterceptor;
    private final CodeckProperties props;

    public WebConfig(AuthInterceptor authInterceptor, CodeckProperties props) {
        this.authInterceptor = authInterceptor;
        this.props = props;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(authInterceptor).addPathPatterns("/api/**");
    }

    /**
     * A raiz não passa pelo resolvedor de recursos (o Spring descarta o caminho vazio): encaminha para o index.html.
     * Sem isso, abrir o endereço do app dava 404 e o Service Worker não instalava (ele guarda "/" no cache).
     */
    @Override
    public void addViewControllers(ViewControllerRegistry registry) {
        String dist = props.frontendDist();
        if (dist != null && !dist.isBlank() && Files.isDirectory(Path.of(dist))) registry.addViewController("/").setViewName("forward:/index.html");
    }

    /**
     * Em produção a API serve o build do frontend na mesma origem (cookies e CSRF sem CORS).
     * Rotas desconhecidas fora de /api caem no index.html (SPA).
     */
    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        String dist = props.frontendDist();
        if (dist == null || dist.isBlank() || !Files.isDirectory(Path.of(dist))) return;
        Path root = Path.of(dist).toAbsolutePath().normalize();
        registry.addResourceHandler("/**")
                .addResourceLocations(root.toUri().toString())
                .resourceChain(true)
                .addResolver(new PathResourceResolver() {
                    @Override
                    protected Resource getResource(String resourcePath, Resource location) throws IOException {
                        if (resourcePath.startsWith("api/") || resourcePath.startsWith("v3/") || resourcePath.startsWith("swagger-ui")) return null;
                        Resource r = location.createRelative(resourcePath);
                        if (r.exists() && r.isReadable()) return r;
                        return new FileSystemResource(root.resolve("index.html"));
                    }
                });
    }
}
