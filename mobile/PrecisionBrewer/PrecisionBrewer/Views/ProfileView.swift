import SwiftUI

struct ProfileView: View {
    @Bindable var account: AccountModel
    @State private var register = false
    @State private var name = ""
    @State private var email = ""
    @State private var password = ""

    var body: some View {
        NavigationStack {
            Form {
                if let user = account.user {
                    Section("Общий аккаунт Brew Notes") {
                        LabeledContent("Имя", value: user.name)
                        LabeledContent("Email", value: user.email)
                        LabeledContent("ID", value: user.id)
                            .font(.footnote).textSelection(.enabled)
                    }
                    Section("Сервер API") { Text(account.address) }
                    Button("Выйти", role: .destructive) { Task { await account.logout() } }
                } else if account.needsRestore {
                    Section("Восстановление сессии") {
                        if account.busy { ProgressView() }
                        else {
                            Button("Повторить подключение") { Task { await account.restore() } }
                            Button("Перейти ко входу") { Task { await account.logout() } }
                        }
                    }
                } else {
                    Section("Сервер API") {
                        TextField("Адрес API", text: $account.address)
                            .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                    }
                    Section {
                        Picker("Аккаунт", selection: $register) {
                            Text("Вход").tag(false)
                            Text("Регистрация").tag(true)
                        }
                        .pickerStyle(.segmented)
                        if register { TextField("Имя", text: $name).textContentType(.name) }
                        TextField("Email", text: $email).keyboardType(.emailAddress)
                            .textContentType(.username).textInputAutocapitalization(.never).autocorrectionDisabled()
                        SecureField("Пароль", text: $password)
                            .textContentType(register ? .newPassword : .password)
                        Button(register ? "Создать аккаунт" : "Войти") {
                            Task {
                                await account.authenticate(name: register ? name : nil, email: email, password: password)
                                if account.user != nil { password = "" }
                            }
                        }
                        .disabled(email.isEmpty || password.isEmpty || (register && name.isEmpty))
                    } footer: {
                        if register { Text("Имя от 2 до 80 символов. Пароль от 10 до 128 символов.") }
                    }
                }
                if let message = account.message {
                    Label(message, systemImage: "exclamationmark.triangle").foregroundStyle(.red)
                }
                if account.busy && !account.needsRestore { ProgressView() }
            }
            .disabled(account.busy)
            .navigationTitle(account.user == nil ? "Precision Brewer" : "Аккаунт")
        }
    }
}
