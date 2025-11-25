/**
 * API 에러 타입 정의
 */
export class ApiError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public path?: string,
    public method?: string,
    public timestamp?: string,
  ) {
    super(message);
    this.name = 'ApiError';
    Object.setPrototypeOf(this, ApiError.prototype);
  }

  static fromResponse(
    response: Response,
    errorData?: {
      message?: string | string[];
      error?: string;
      path?: string;
      method?: string;
      timestamp?: string;
    },
  ): ApiError {
    const statusCode = response.status;
    let message = 'An error occurred';

    if (errorData) {
      if (typeof errorData.message === 'string') {
        message = errorData.message;
      } else if (Array.isArray(errorData.message)) {
        message = errorData.message.join(', ');
      } else if (errorData.error) {
        message = errorData.error;
      }
    }

    return new ApiError(
      message,
      statusCode,
      errorData?.path,
      errorData?.method,
      errorData?.timestamp,
    );
  }

  get userMessage(): string {
    switch (this.statusCode) {
      case 400:
        return '잘못된 요청입니다. 입력값을 확인해주세요.';
      case 401:
        return '인증이 필요합니다.';
      case 403:
        return '권한이 없습니다.';
      case 404:
        return '요청한 리소스를 찾을 수 없습니다.';
      case 429:
        return '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.';
      case 500:
        return '서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요.';
      case 503:
        return '서비스를 일시적으로 사용할 수 없습니다. 잠시 후 다시 시도해주세요.';
      default:
        return this.message || '알 수 없는 오류가 발생했습니다.';
    }
  }
}

/**
 * 타임아웃 에러
 */
export class TimeoutError extends Error {
  constructor(message: string = 'Request timeout') {
    super(message);
    this.name = 'TimeoutError';
    Object.setPrototypeOf(this, TimeoutError.prototype);
  }
}

/**
 * 네트워크 에러
 */
export class NetworkError extends Error {
  constructor(message: string = 'Network error') {
    super(message);
    this.name = 'NetworkError';
    Object.setPrototypeOf(this, NetworkError.prototype);
  }
}

