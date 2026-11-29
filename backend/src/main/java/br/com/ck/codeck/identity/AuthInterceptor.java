package br.com.ck.codeck.identity;

import br.com.ck.codeck.common.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.stereotype.Component;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;

import java.util.Arrays;

@Component
public class AuthInterceptor implements HandlerInterceptor {
    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (!(handler instanceof HandlerMethod hm)) return true;
        RequireRole ann = AnnotatedElementUtils.findMergedAnnotation(hm.getMethod(), RequireRole.class);
        if (ann == null) ann = AnnotatedElementUtils.findMergedAnnotation(hm.getBeanType(), RequireRole.class);
        if (ann == null) return true;
        User u = (User) request.getAttribute(CurrentUser.USER_ATTR);
        if (u == null) throw ApiException.unauthorized();
        if (ann.value().length > 0 && Arrays.stream(ann.value()).noneMatch(u::has)) throw ApiException.forbidden();
        return true;
    }
}
